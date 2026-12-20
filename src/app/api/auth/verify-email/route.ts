import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashEmailVerificationToken } from "@/lib/email-service";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawToken = typeof body?.token === "string" ? body.token.trim() : "";
    const action = body?.action === "deny" ? "deny" : "confirm";

    if (!rawToken || rawToken.length < 32) {
      return NextResponse.json(
        { error: "Lien de confirmation invalide ou incomplet." },
        { status: 400 }
      );
    }

    const tokenHash = hashEmailVerificationToken(rawToken);

    const user = await prisma.user.findUnique({
      where: { emailVerificationTokenHash: tokenHash },
      include: { establishment: true }
    });

    if (!user) {
      return NextResponse.json(
        { error: "Ce lien de confirmation est invalide ou a déjà été utilisé." },
        { status: 400 }
      );
    }

    if (user.emailVerified) {
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        message: "Votre adresse e-mail est déjà confirmée. Vous pouvez vous connecter."
      });
    }

    if (user.emailVerificationExpiresAt && user.emailVerificationExpiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        {
          error:
            "Ce lien de confirmation a expiré (valable 24 h). Demandez un nouvel e-mail depuis la page de connexion.",
          code: "TOKEN_EXPIRED",
          email: user.email
        },
        { status: 400 }
      );
    }

    if (action === "deny") {
      const tenantId = user.tenantId;

      await prisma.user.delete({ where: { id: user.id } });

      // Si l'établissement créé lors de cette inscription n'a aucun autre utilisateur ni élève, le supprimer proprement
      if (tenantId) {
        const [otherUsers, studentsCount, paymentsCount] = await Promise.all([
          prisma.user.count({ where: { tenantId } }),
          prisma.student.count({ where: { tenantId } }),
          prisma.paymentTransaction.count({ where: { tenantId } })
        ]);
        if (otherUsers === 0 && studentsCount === 0 && paymentsCount === 0) {
          await prisma.establishment.delete({ where: { id: tenantId } }).catch(() => {});
        }
      }

      return NextResponse.json({
        success: true,
        action: "denied",
        message:
          "Merci de nous avoir prévenus. Cette demande de création de compte a été annulée et supprimée."
      });
    }

    // Confirmation validée : activer définitivement le compte et invalider le jeton
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifiedAt: new Date(),
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null
      }
    });

    return NextResponse.json({
      success: true,
      action: "confirmed",
      email: user.email,
      schoolName: user.establishment?.name || null,
      message: "Merci ! Votre adresse e-mail est confirmée. Vous pouvez maintenant vous connecter."
    });
  } catch (error) {
    console.error("POST /api/auth/verify-email error:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la vérification de votre adresse e-mail." },
      { status: 500 }
    );
  }
}
