import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import {
  getClassesFromDb,
  createClassInDb,
  batchCreateClassesInDb,
  updateClassInDb,
  deleteClassInDb
} from "@/lib/prisma-repo";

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

    const classes = await getClassesFromDb(tenantId);
    return NextResponse.json({ success: true, classes });
  } catch (error) {
    console.error("GET /api/classes error:", error);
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
      return NextResponse.json({ error: "Action réservée aux directeurs et administrateurs" }, { status: 403 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const body = await request.json();
    const { mode, name, level, capacity, monthlyTuition, levelName, levelCategory, divisions, capacityPerClass, tuition } = body;

    // Mode Assistant par lot (ex: 6ème A, 6ème B, 6ème C)
    if (mode === "BATCH" && levelName && divisions && Array.isArray(divisions)) {
      const created = await batchCreateClassesInDb(
        tenantId,
        levelName,
        levelCategory || "COLLEGE",
        divisions,
        Number(capacityPerClass) || 45,
        tuition ? Number(tuition) : undefined
      );
      const classes = await getClassesFromDb(tenantId);
      return NextResponse.json({ success: true, created, classes });
    }

    // Mode Classe unique
    if (!name || !level) {
      return NextResponse.json({ error: "Le nom et le niveau de la classe sont requis." }, { status: 400 });
    }

    const newClass = await createClassInDb(tenantId, {
      name,
      level,
      capacity: Number(capacity) || 45,
      monthlyTuition: Number(monthlyTuition) || 95000
    });

    const classes = await getClassesFromDb(tenantId);
    return NextResponse.json({ success: true, class: newClass, classes });
  } catch (error: any) {
    console.error("POST /api/classes error:", error);
    return NextResponse.json({ error: error?.message || "Erreur création classe" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    if (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Action réservée aux directeurs et administrateurs" }, { status: 403 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const body = await request.json();
    const { id, capacity, name, level, monthlyTuition } = body;

    if (!id) {
      return NextResponse.json({ error: "ID de classe manquant" }, { status: 400 });
    }

    const updated = await updateClassInDb(tenantId, id, {
      name,
      level,
      capacity: capacity !== undefined ? Number(capacity) : undefined,
      monthlyTuition: monthlyTuition !== undefined ? Number(monthlyTuition) : undefined
    });

    if (!updated) {
      return NextResponse.json({ error: "Classe introuvable" }, { status: 404 });
    }

    const classes = await getClassesFromDb(tenantId);
    return NextResponse.json({ success: true, class: updated, classes });
  } catch (error: any) {
    console.error("PATCH /api/classes error:", error);
    return NextResponse.json({ error: error?.message || "Erreur mise à jour classe" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    if (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Action réservée aux directeurs et administrateurs" }, { status: 403 });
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

    const deleted = await deleteClassInDb(tenantId, id);
    const classes = await getClassesFromDb(tenantId);
    return NextResponse.json({ success: deleted, classes });
  } catch (error) {
    console.error("DELETE /api/classes error:", error);
    return NextResponse.json({ error: "Erreur suppression classe" }, { status: 500 });
  }
}
