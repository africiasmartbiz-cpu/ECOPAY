import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getAlertsFromDb, createAlertInDb, resolveAlertInDb, deleteAlertInDb } from "@/lib/prisma-repo";

async function resolveTenantId(user: { tenantId: string | null; role: string }) {
  if (user.tenantId) return user.tenantId;
  if (user.role === "SUPER_ADMIN") {
    const firstEst = await prisma.establishment.findFirst({ select: { id: true } });
    return firstEst?.id || null;
  }
  return null;
}

export async function GET(request: Request) {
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
    const roleParam = searchParams.get("role") || user.role;
    const effectiveScopeRole =
      roleParam === "DIRECTOR" || roleParam === "ACCOUNTANT" ? roleParam : user.role;
    const viewerKey = `${effectiveScopeRole}:${user.id}`;

    const alerts = await getAlertsFromDb(tenantId, roleParam, viewerKey);
    return NextResponse.json({ success: true, alerts });
  } catch (error) {
    console.error("GET /api/alerts error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    if (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "SUPER_ADMIN" && user.role !== "DIRECTOR" && user.role !== "ACCOUNTANT") {
      return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const body = await request.json();
    const { targetRole, category, title, description, priority } = body;

    if (!title || !description || !targetRole || !category) {
      return NextResponse.json(
        { error: "Veuillez renseigner le titre, la description, la catégorie et le destinataire de l'alerte." },
        { status: 400 }
      );
    }

    const validTargets = ["DIRECTOR", "ACCOUNTANT", "BOTH"];
    if (!validTargets.includes(targetRole)) {
      return NextResponse.json({ error: "Destinataire invalide" }, { status: 400 });
    }

    const validCategories = ["PAYMENT_DELAY", "STUDENT_COUNT", "CASH_DISCREPANCY", "OTHER"];
    if (!validCategories.includes(category)) {
      return NextResponse.json({ error: "Catégorie d'anomalie invalide" }, { status: 400 });
    }

    const alert = await createAlertInDb({
      tenantId,
      creatorId: user.id,
      creatorName: `${user.fullName} (${user.role === "ESTABLISHMENT_ADMIN" ? "Admin" : user.role})`,
      targetRole,
      category,
      title: title.trim(),
      description: description.trim(),
      priority: priority || "NORMAL"
    });

    return NextResponse.json({ success: true, alert });
  } catch (error: any) {
    console.error("POST /api/alerts error:", error);
    return NextResponse.json({ error: error?.message || "Erreur enregistrement alerte" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const body = await request.json();
    const { id, action } = body;

    if (!id || action !== "RESOLVE") {
      return NextResponse.json({ error: "Paramètres manquants ou invalides" }, { status: 400 });
    }

    const resolved = await resolveAlertInDb(id, `${user.fullName} (${user.role})`);
    if (!resolved) {
      return NextResponse.json({ error: "Alerte introuvable" }, { status: 404 });
    }

    return NextResponse.json({ success: true, alert: resolved });
  } catch (error: any) {
    console.error("PATCH /api/alerts error:", error);
    return NextResponse.json({ error: error?.message || "Erreur mise à jour alerte" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    if (user.role === "PARENT") {
      return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
    }

    const tenantId = await resolveTenantId(user);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id");
    const roleParam = searchParams.get("role");
    if (!id) {
      try {
        const body = await request.json();
        id = body?.id;
      } catch (e) {}
    }

    if (!id) {
      return NextResponse.json({ error: "Identifiant du message d'alerte manquant" }, { status: 400 });
    }

    const effectiveScopeRole =
      roleParam === "DIRECTOR" || roleParam === "ACCOUNTANT" ? roleParam : user.role;
    const viewerKey = `${effectiveScopeRole}:${user.id}`;

    const deleted = await deleteAlertInDb(id, tenantId, viewerKey);
    if (!deleted) {
      return NextResponse.json({ error: "Message d'alerte introuvable" }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Message d'alerte supprimé avec succès." });
  } catch (error: any) {
    console.error("DELETE /api/alerts error:", error);
    return NextResponse.json({ error: error?.message || "Erreur suppression alerte" }, { status: 500 });
  }
}
