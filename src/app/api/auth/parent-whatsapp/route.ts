import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { createSessionToken, COOKIE_NAME, SessionUser } from "@/lib/auth";
import { normalizeTogoPhone } from "@/lib/formatters";
import { generateWhatsAppClickToChatUrl } from "@/lib/whatsapp";
import { findParentWithChildrenFromDb } from "@/lib/prisma-repo";
import { validatePhoneNumber } from "@/lib/validators";

const OTP_COOKIE_NAME = "ecofrais_parent_otp";

function getOtpSecret(): Uint8Array {
  return new TextEncoder().encode(process.env.JWT_SECRET || "schoolpay_super_secret_jwt_key_2025_africa_west_togo_32bytes");
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, phone, code } = body;

    const phoneCheck = validatePhoneNumber(phone, { required: true });
    if (!phoneCheck.valid) {
      return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
    }
    const cleanPhone = phoneCheck.normalized;

    const { cleanDigits } = normalizeTogoPhone(cleanPhone);
    const last8 = cleanDigits.slice(-8);

    const { parent, children } = await findParentWithChildrenFromDb(cleanPhone);

    // =========================================================================
    // ÉTAPE 1 : ENVOI DU CODE OTP PAR WHATSAPP
    // =========================================================================
    if (action === "SEND_OTP") {
      if (!parent || !children || children.length === 0) {
        return NextResponse.json(
          {
            error: `Aucun élève inscrit n'a été trouvé avec le numéro WhatsApp « ${cleanPhone} ». La connexion parent est strictement réservée au numéro WhatsApp enregistré dans le dossier scolaire de l'élève à l'établissement. Veuillez contacter l'école pour enregistrer ou mettre à jour votre numéro.`
          },
          { status: 404 }
        );
      }

      const generatedCode = Math.floor(1000 + Math.random() * 9000).toString();
      const establishment = await prisma.establishment.findUnique({ where: { id: parent.tenantId } });
      const studentNamesList = children.map(c => `${c.firstName} (${c.className})`).join(", ");

      const whatsappText = `*ECO & FRAIS — Application de Gestion Scolaire*\n\nBonjour *${parent.fullName}*,\n\nVotre code de connexion pour accéder à l'espace scolarité de vos enfants (*${studentNamesList}*) à *${establishment?.name || "l'établissement"}* est :\n\n🔐 Code : *${generatedCode}*\n\n_Ce code est strictement confidentiel et expire dans 10 minutes._\n\nECO & FRAIS Togo (XOF)`;

      const waResult = generateWhatsAppClickToChatUrl(parent.phone, whatsappText);

      // Journaliser dans PostgreSQL
      try {
        await prisma.notificationLog.create({
          data: {
            tenantId: parent.tenantId,
            recipientPhone: parent.phone,
            channel: "WHATSAPP_CLICK",
            templateCode: "OTP_LOGIN",
            content: `Code de sécurité de connexion WhatsApp ECO & FRAIS`,
            status: "SENT"
          }
        });
      } catch (e) {}

      // Stocker l'OTP signé dans un cookie HttpOnly (compatible multi-lambdas Netlify)
      const otpJwt = await new SignJWT({ last8, code: generatedCode, parentId: parent.id })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("10m")
        .sign(getOtpSecret());

      const response = NextResponse.json({
        success: true,
        message: `Code de sécurité envoyé directement vers WhatsApp au ${parent.phone}`,
        parentName: parent.fullName,
        schoolName: establishment?.name || "Établissement Scolaire",
        childrenCount: children.length,
        childrenNames: children.map(c => `${c.firstName} (${c.className})`),
        whatsappUrl: waResult.url,
        whatsappText,
        simulatedCode: generatedCode
      });

      response.cookies.set(OTP_COOKIE_NAME, otpJwt, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 10
      });

      return response;
    }

    // =========================================================================
    // ÉTAPE 2 : VÉRIFICATION DU CODE OTP & CONNEXION DIRECTE
    // =========================================================================
    if (action === "VERIFY_OTP") {
      const cleanCode = (code || "").trim();
      if (!cleanCode) {
        return NextResponse.json(
          { error: "Veuillez saisir le code reçu par WhatsApp." },
          { status: 400 }
        );
      }

      if (!parent || !children || children.length === 0) {
        return NextResponse.json(
          { error: "Aucun élève inscrit n'est associé à ce numéro WhatsApp. Accès refusé." },
          { status: 403 }
        );
      }

      const otpToken = cookies().get(OTP_COOKIE_NAME)?.value;
      if (!otpToken) {
        return NextResponse.json(
          { error: "Aucun code n'a été demandé pour ce numéro ou la session a expiré. Veuillez demander un nouveau code WhatsApp." },
          { status: 401 }
        );
      }

      let otpPayload: any = null;
      try {
        const verified = await jwtVerify(otpToken, getOtpSecret());
        otpPayload = verified.payload;
      } catch (e) {
        return NextResponse.json(
          { error: "Le code envoyé sur WhatsApp a expiré (validité 10 minutes). Veuillez demander un nouveau code." },
          { status: 401 }
        );
      }

      if (otpPayload.last8 !== last8 || otpPayload.code !== cleanCode) {
        return NextResponse.json(
          {
            error: `Code incorrect : Le code saisi « ${cleanCode} » n'est pas identique au code envoyé sur WhatsApp. Veuillez ouvrir votre WhatsApp et saisir le code exact à 4 chiffres.`
          },
          { status: 401 }
        );
      }

      const est = await prisma.establishment.findUnique({ where: { id: parent.tenantId } });

      const sessionUser: SessionUser = {
        id: `parent-session-${parent.id}`,
        email: parent.email || `parent.${parent.id}@ecofrais.tg`,
        fullName: parent.fullName,
        role: "PARENT",
        tenantId: parent.tenantId,
        establishmentName: est?.name || "Établissement Scolaire",
        establishmentCode: est?.code || "SCH",
        parentId: parent.id
      };

      const token = await createSessionToken(sessionUser);

      const response = NextResponse.json({
        success: true,
        redirectUrl: "/parent",
        user: sessionUser
      });

      // Cookie de session pure (sans maxAge)
      response.cookies.set(COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/"
      });

      // Supprimer le cookie OTP après usage
      response.cookies.set(OTP_COOKIE_NAME, "", {
        httpOnly: true,
        expires: new Date(0),
        path: "/"
      });

      return response;
    }

    return NextResponse.json({ error: "Action non reconnue." }, { status: 400 });
  } catch (error: any) {
    console.error("Erreur parent-whatsapp login:", error);
    return NextResponse.json({ error: error?.message || "Erreur technique" }, { status: 500 });
  }
}
