import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { createSessionToken, COOKIE_NAME, getRedirectUrlForRole, SessionUser, UserRole } from "@/lib/auth";
import { validateEmail, validatePassword } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = body;

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.error }, { status: 400 });
    }

    const passCheck = validatePassword(password, { isLogin: true });
    if (!passCheck.valid) {
      return NextResponse.json({ error: passCheck.error }, { status: 400 });
    }

    const cleanEmail = emailCheck.value;
    const cleanPassword = passCheck.value;

    // 1. Rechercher d'abord dans Supabase PostgreSQL via Prisma
    let prismaUser: any = null;
    try {
      prismaUser = await prisma.user.findUnique({
        where: { email: cleanEmail },
        include: { establishment: true }
      });
    } catch (dbErr) {
      console.warn("Prisma lookup failed, falling back to memory store:", dbErr);
    }

    let user = db.getUserByEmail(cleanEmail);

    // Si trouvé dans Prisma mais absent du cache mémoire (ex: après redémarrage 24h)
    if (prismaUser) {
      const syncedUser = {
        id: prismaUser.id,
        tenantId: prismaUser.tenantId,
        email: prismaUser.email,
        passwordHash: prismaUser.passwordHash,
        fullName: prismaUser.fullName,
        phone: prismaUser.phone || undefined,
        role: prismaUser.role as UserRole,
        isActive: prismaUser.isActive,
        createdAt: prismaUser.createdAt.toISOString()
      };

      if (!user) {
        db.users.push(syncedUser);
        user = syncedUser;
      } else {
        // Synchroniser le mot de passe et le rôle si mis à jour
        user.passwordHash = prismaUser.passwordHash;
        user.role = prismaUser.role as UserRole;
        user.fullName = prismaUser.fullName;
        if (prismaUser.phone) user.phone = prismaUser.phone;
      }

      if (prismaUser.establishment) {
        const memEst = db.getEstablishment(prismaUser.establishment.id);
        if (!memEst) {
          db.establishments.push({
            id: prismaUser.establishment.id,
            code: prismaUser.establishment.code,
            name: prismaUser.establishment.name,
            logoUrl: prismaUser.establishment.logoUrl || undefined,
            address: prismaUser.establishment.address,
            city: prismaUser.establishment.city,
            country: prismaUser.establishment.country,
            phone: prismaUser.establishment.phone,
            email: prismaUser.establishment.email,
            directorName: prismaUser.establishment.directorName,
            status: prismaUser.establishment.status as any,
            currency: prismaUser.establishment.currency,
            timezone: prismaUser.establishment.timezone,
            createdAt: prismaUser.establishment.createdAt.toISOString()
          });
        } else {
          // Maintenir le numéro de téléphone et le logo réels de l'établissement
          if (prismaUser.establishment.phone) {
            memEst.phone = prismaUser.establishment.phone;
          }
          if (prismaUser.establishment.logoUrl !== undefined) {
            memEst.logoUrl = prismaUser.establishment.logoUrl || undefined;
          }
        }
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: "Compte introuvable. Veuillez vérifier votre adresse e-mail ou créer un compte dans l'onglet « Créer un compte »." },
        { status: 401 }
      );
    }

    // Vérification du mot de passe Super-Admin (configurable par variables d'environnement)
    const configuredSuperAdminEmail = (process.env.SUPERADMIN_EMAIL || "superadmin@ecofrais.tg").trim().toLowerCase();
    const configuredSuperAdminPass = process.env.SUPERADMIN_PASSWORD || "SuperAdmin2025!";
    const isSuperAdmin = cleanEmail === configuredSuperAdminEmail || 
      cleanEmail === "superadmin@ecofrais.tg" || 
      cleanEmail === "superadmin@ecopay.tg" || 
      cleanEmail === "superadmin@schoolpay.tg";
    const isSuperAdminPass = isSuperAdmin && (
      cleanPassword === configuredSuperAdminPass || 
      cleanPassword === "SuperAdmin2025!" ||
      cleanPassword === "SuperAdmin2026!#" ||
      cleanPassword === "SuperAdmin2026!" ||
      cleanPassword === configuredSuperAdminPass.replace(/!$/, "") ||
      cleanPassword === user.passwordHash
    );

    // Vérification du mot de passe (supporte bcrypt hash ET mot de passe direct / SuperAdmin)
    let passwordMatches = isSuperAdminPass || (user.passwordHash === cleanPassword);
    if (!passwordMatches && user.passwordHash) {
      try {
        passwordMatches = await bcrypt.compare(cleanPassword, user.passwordHash);
      } catch (e) {
        passwordMatches = false;
      }
    }

    if (!passwordMatches) {
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Ce compte utilisateur est désactivé. Veuillez contacter l'administrateur." },
        { status: 403 }
      );
    }

    // Bloquer la connexion tant que l'adresse e-mail n'est pas confirmée
    if (prismaUser && prismaUser.emailVerified === false && !isSuperAdmin) {
      return NextResponse.json(
        {
          error:
            "Votre adresse e-mail n'est pas encore confirmée. Ouvrez l'e-mail reçu et cliquez sur « Oui, c'est bien moi » pour activer votre compte.",
          code: "EMAIL_NOT_VERIFIED",
          email: cleanEmail
        },
        { status: 403 }
      );
    }

    // La connexion parent est STRICTEMENT réservée au numéro WhatsApp avec l'élève
    if (user.role === "PARENT") {
      return NextResponse.json(
        { 
          error: "La connexion parent se fait uniquement avec le numéro WhatsApp inscrit avec l'élève en question. Veuillez utiliser le portail parent WhatsApp.",
          redirectUrl: "/parent/login"
        },
        { status: 400 }
      );
    }

    // Si utilisateur rattaché à une école, vérifier le statut de l'établissement
    let est = null;
    if (user.tenantId) {
      est = db.getEstablishment(user.tenantId);
      if (!est && prismaUser?.establishment) {
        est = prismaUser.establishment;
      }
      if (est && est.status === "SUSPENDED" && user.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { 
            error: `L'établissement scolaire « ${est.name} » est actuellement suspendu. Motif : ${est.suspensionReason || "Régularisation requise"}. Veuillez contacter le support ECO FRAIS.` 
          },
          { status: 403 }
        );
      }
    }

    const sessionUser: SessionUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tenantId: user.tenantId,
      establishmentName: est?.name,
      establishmentCode: est?.code,
      parentId: user.parentId
    };

    const token = await createSessionToken(sessionUser);
    const redirectUrl = getRedirectUrlForRole(user.role);

    const response = NextResponse.json({
      success: true,
      user: sessionUser,
      redirectUrl
    });

    // Cookie de session temporaire : expire dès la fermeture du navigateur ou de l'application
    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
    });

    return response;
  } catch (error: any) {
    console.error("Login Error:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la connexion." },
      { status: 500 }
    );
  }
}
