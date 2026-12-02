import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getFeesFromDb, saveFeeInDb, deleteFeeInDb } from "@/lib/prisma-repo";

async function resolveTenantId(user: { tenantId: string | null; role: string }) {
  if (user.tenantId) return user.tenantId;
  if (user.role === "SUPER_ADMIN") {
    const firstEst = await prisma.establishment.findFirst({ select: { id: true } });
    return firstEst?.id || null;
  }
  return null;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const fees = await getFeesFromDb(tenantId);
    return NextResponse.json({ success: true, fees });
  } catch (error: any) {
    console.error("Erreur GET fees:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    if (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Action réservée aux administrateurs et directeurs" }, { status: 403 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const body = await request.json();
    const { name, level, paymentMode, academicYear, annualAmount, monthlyAmount, discountAnnual, tranches, id } = body;

    if (!name || !annualAmount) {
      return NextResponse.json(
        { error: "Veuillez renseigner le libellé et le montant annuel de l'écolage." },
        { status: 400 }
      );
    }

    const cleanId = id && typeof id === "string" && id.trim().length > 0 ? id.trim() : undefined;

    const saved = await saveFeeInDb(tenantId, {
      id: cleanId,
      name,
      level: level || "TOUS",
      academicYear: academicYear || "2024-2025",
      paymentMode: paymentMode || "MIXTE",
      annualAmount: Number(annualAmount) || 100000,
      monthlyAmount: Number(monthlyAmount) || Math.round((Number(annualAmount) || 100000) / 10),
      discountAnnual: Number(discountAnnual) || 0,
      tranches: Array.isArray(tranches) ? tranches : undefined
    });

    return NextResponse.json({ success: true, fee: saved });
  } catch (error: any) {
    console.error("Erreur enregistrement tarif:", error);
    return NextResponse.json({ error: error?.message || "Erreur enregistrement tarif" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 });
    }

    const deleted = await deleteFeeInDb(tenantId, id);
    return NextResponse.json({ success: deleted });
  } catch (error: any) {
    console.error("Erreur suppression tarif:", error);
    return NextResponse.json({ error: "Erreur suppression tarif" }, { status: 500 });
  }
}
