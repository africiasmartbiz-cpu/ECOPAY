import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { createSessionToken, COOKIE_NAME, SessionUser } from "@/lib/auth";

export async function POST(request: Request) {
  return handleSwitch(request);
}

export async function GET(request: Request) {
  const result = await handleSwitch(request, true);
  return result;
}

async function handleSwitch(request: Request, redirect: boolean = false) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      if (redirect) return NextResponse.redirect(new URL("/login", request.url));
      return NextResponse.json({ error: "Non autorisé. Veuillez vous connecter." }, { status: 401 });
    }

    // Sécurité stricte : Les comptes PARENT ou non rattachés ne peuvent en aucun cas s'auto-promouvoir
    if (user.role === "PARENT" || !user.tenantId) {
      if (redirect) return NextResponse.redirect(new URL("/parent", request.url));
      return NextResponse.json({ error: "Accès strictement refusé aux comptes parents." }, { status: 403 });
    }

    const tenantId = user.tenantId;

    // 1. Rechercher le compte Administrateur de cet établissement (PostgreSQL puis RAM)
    let adminUser: { id: string; email: string; fullName: string } | null = null;
    try {
      adminUser = await prisma.user.findFirst({
        where: { tenantId, role: "ESTABLISHMENT_ADMIN", isActive: true },
        select: { id: true, email: true, fullName: true }
      });
      if (!adminUser) {
        adminUser = await prisma.user.findFirst({
          where: { tenantId, role: "DIRECTOR", isActive: true },
          select: { id: true, email: true, fullName: true }
        });
      }
    } catch (e) {}

    if (!adminUser) {
      const memAdmin =
        db.users.find(u => u.tenantId === tenantId && u.role === "ESTABLISHMENT_ADMIN" && u.isActive !== false) ||
        db.users.find(u => u.tenantId === tenantId && u.role === "DIRECTOR" && u.isActive !== false);
      if (memAdmin) adminUser = memAdmin;
    }

    let est: { name: string; code: string } | null = db.getEstablishment(tenantId) || null;
    if (!est) {
      try {
        est = await prisma.establishment.findUnique({
          where: { id: tenantId },
          select: { name: true, code: true }
        });
      } catch (e) {}
    }

    const sessionUser: SessionUser = {
      id: adminUser ? adminUser.id : user.id,
      email: adminUser ? adminUser.email : `admin@${tenantId}.tg`,
      fullName: adminUser ? adminUser.fullName : "Administrateur Établissement",
      role: "ESTABLISHMENT_ADMIN",
      tenantId: tenantId,
      establishmentName: est?.name || user?.establishmentName || "Complexe Scolaire",
      establishmentCode: est?.code || user?.establishmentCode || "SCH"
    };

    const token = await createSessionToken(sessionUser);

    if (redirect) {
      const response = NextResponse.redirect(new URL("/admin", request.url));
      response.cookies.set(COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/"
      });
      return response;
    }

    const response = NextResponse.json({
      success: true,
      redirectUrl: "/admin",
      user: sessionUser
    });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
    });

    return response;
  } catch (error: any) {
    console.error("Erreur switch-to-admin:", error);
    if (redirect) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.json({ error: error?.message || "Erreur" }, { status: 500 });
  }
}
