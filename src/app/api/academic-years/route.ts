import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getAcademicYearsFromDb, switchOrCreateAcademicYearInDb } from "@/lib/prisma-repo";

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

    const data = await getAcademicYearsFromDb(tenantId);
    return NextResponse.json({
      success: true,
      currentYear: data.currentYear,
      academicYears: data.academicYears
    });
  } catch (error: any) {
    console.error("GET /api/academic-years error:", error);
    return NextResponse.json({ error: "Erreur lors de la récupération des années scolaires." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    if (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Seule la Direction ou l'Administration peut changer l'année scolaire." },
        { status: 403 }
      );
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const body = await request.json();
    const { name } = body;

    const data = await switchOrCreateAcademicYearInDb(tenantId, name);
    return NextResponse.json({
      success: true,
      message: `Année scolaire active basculée sur « ${data.currentYear.name} ».`,
      currentYear: data.currentYear,
      academicYears: data.academicYears
    });
  } catch (error: any) {
    console.error("POST /api/academic-years error:", error);
    return NextResponse.json(
      { error: error?.message || "Impossible de changer l'année scolaire." },
      { status: 400 }
    );
  }
}
