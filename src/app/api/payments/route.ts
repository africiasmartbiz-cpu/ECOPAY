import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getPaymentsFromDb, processPaymentInDb } from "@/lib/prisma-repo";
import { validatePhoneNumber } from "@/lib/validators";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  let tenantId = user.tenantId;
  if (!tenantId && user.role === "SUPER_ADMIN") {
    const firstEst = await prisma.establishment.findFirst({ select: { id: true } });
    tenantId = firstEst?.id || null;
  }

  if (!tenantId) {
    return NextResponse.json({ payments: [] });
  }

  try {
    const payments = await getPaymentsFromDb(tenantId);
    return NextResponse.json({
      success: true,
      payments
    });
  } catch (error: any) {
    console.error("GET /api/payments error:", error);
    return NextResponse.json({ error: "Erreur lors de la récupération des paiements" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  // Le comptable, l'administrateur et la direction peuvent encaisser
  if (user.role !== "ACCOUNTANT" && user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Accès refusé. Seul le service de gestion peut enregistrer un encaissement." },
      { status: 403 }
    );
  }

  const tenantId = user.tenantId;
  if (!tenantId) {
    return NextResponse.json({ error: "Établissement non identifié" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { studentId, amount, paymentMethod, referenceNumber, payerName, payerPhone, notes, idempotencyKey } = body;

    if (!studentId || !amount || !paymentMethod) {
      return NextResponse.json(
        { error: "Veuillez renseigner l'élève, le montant et le mode de paiement." },
        { status: 400 }
      );
    }

    const validMethods = ["ESPECES", "TMONEY", "FLOOZ", "VIREMENT", "CHEQUE"];
    if (!validMethods.includes(paymentMethod)) {
      return NextResponse.json(
        { error: "Mode de paiement invalide. Choisissez Espèces, TMoney, Flooz, Virement ou Chèque." },
        { status: 400 }
      );
    }

    const parsedAmount = parseInt(amount, 10);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json(
        { error: "Le montant doit être un entier supérieur à zéro." },
        { status: 400 }
      );
    }

    let cleanPayerPhone = payerPhone;
    if (payerPhone && String(payerPhone).trim()) {
      const phoneCheck = validatePhoneNumber(payerPhone, { required: false });
      if (!phoneCheck.valid) {
        return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
      }
      cleanPayerPhone = phoneCheck.normalized;
    }

    const result = await processPaymentInDb({
      tenantId,
      studentId,
      amount: parsedAmount,
      paymentMethod,
      referenceNumber,
      receivedByUserId: user.id,
      receivedByName: user.fullName,
      payerName,
      payerPhone: cleanPayerPhone,
      notes,
      idempotencyKey
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      payment: result.payment,
      newBalance: result.newBalance
    });
  } catch (error: any) {
    console.error("Payment API error:", error);
    return NextResponse.json({ error: error.message || "Erreur serveur lors de l'encaissement" }, { status: 500 });
  }
}
