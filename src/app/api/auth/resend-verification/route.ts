import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateEmail } from "@/lib/validators";
import {
  generateEmailVerificationToken,
  isEmailServiceConfigured,
  resolveAppBaseUrl,
  sendAccountConfirmationEmail
} from "@/lib/email-service";

const RESEND_COOLDOWN_MS = 60 * 1000;
const TTL_MS = 24 * 60 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const emailCheck = validateEmail(body?.email);
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.error }, { status: 400 });
    }

    if (!isEmailServiceConfigured()) {
      return NextResponse.json(
        {
          error:
            "Le service d'envoi d'e-mails de confirmation n'est pas encore configuré sur le serveur (SMTP Gmail ou Resend)."
        },
        { status: 503 }
      );
    }

    const cleanEmail = emailCheck.value;
    const genericMessage =
      "Si un compte est en attente de confirmation pour cette adresse, un nouvel e-mail vient d'être envoyé.";

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { establishment: true }
    });

    if (!user || user.emailVerified) {
      return NextResponse.json({ success: true, message: genericMessage });
    }

    // Limite anti-spam : 1 envoi par minute
    if (user.emailVerificationExpiresAt) {
      const issuedAt = user.emailVerificationExpiresAt.getTime() - TTL_MS;
      const elapsed = Date.now() - issuedAt;
      if (elapsed >= 0 && elapsed < RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        return NextResponse.json(
          { error: `Veuillez patienter ${waitSec} seconde(s) avant de renvoyer un e-mail.` },
          { status: 429 }
        );
      }
    }

    const { rawToken, tokenHash, expiresAt } = generateEmailVerificationToken();

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: expiresAt
      }
    });

    const baseUrl = resolveAppBaseUrl(request);
    const confirmUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
    const denyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}&action=deny`;

    const mailResult = await sendAccountConfirmationEmail({
      to: user.email,
      fullName: user.fullName,
      schoolName: user.establishment?.name || "votre établissement",
      confirmUrl,
      denyUrl
    });

    if (!mailResult.ok) {
      return NextResponse.json(
        { error: mailResult.error || "Impossible de renvoyer l'e-mail de confirmation." },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("POST /api/auth/resend-verification error:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors du renvoi de l'e-mail de confirmation." },
      { status: 500 }
    );
  }
}
