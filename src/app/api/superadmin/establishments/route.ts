import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Accès strictement réservé au Super-Administrateur" }, { status: 403 });
  }

  try {
    const dbEsts = await prisma.establishment.findMany({
      include: {
        _count: {
          select: {
            students: true,
            users: true
          }
        },
        subscriptions: {
          include: { plan: true },
          orderBy: { createdAt: "desc" },
          take: 1
        }
      },
      orderBy: { createdAt: "desc" }
    });

    const establishments = dbEsts.map(est => {
      const sub = est.subscriptions[0];
      return {
        id: est.id,
        code: est.code,
        name: est.name,
        logoUrl: est.logoUrl,
        address: est.address,
        city: est.city,
        country: est.country,
        phone: est.phone,
        email: est.email,
        directorName: est.directorName,
        status: est.status,
        suspensionReason: est.suspensionReason,
        currency: est.currency,
        timezone: est.timezone,
        createdAt: est.createdAt.toISOString(),
        studentCount: est._count.students,
        userCount: est._count.users,
        subscription: sub
          ? {
              planName: sub.plan?.name || "Sans abonnement",
              billingCycle: sub.billingCycle,
              status: sub.status,
              endDate: sub.endDate.toISOString()
            }
          : null
      };
    });

    const totalStudents = establishments.reduce((acc, e) => acc + e.studentCount, 0);
    const totalUsers = establishments.reduce((acc, e) => acc + e.userCount, 0);
    const activeSchools = establishments.filter(e => e.status === "ACTIVE").length;
    const suspendedSchools = establishments.filter(e => e.status === "SUSPENDED").length;
    const openTickets = await prisma.supportTicket.count({
      where: { status: { notIn: ["RESOLVED", "CLOSED"] } }
    });

    return NextResponse.json({
      establishments,
      stats: {
        totalEstablishments: establishments.length,
        activeSchools,
        suspendedSchools,
        totalStudents,
        totalUsers,
        platformMRR: 0,
        openTickets
      },
      plans: db.subscriptionPlans
    });
  } catch (e: any) {
    console.error("GET /api/superadmin/establishments error:", e);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Accès strictement réservé au Super-Administrateur" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { establishmentId, action, reason } = body;

    if (!establishmentId || !action) {
      return NextResponse.json({ error: "Identifiant et action requis" }, { status: 400 });
    }

    let newStatus: "ACTIVE" | "SUSPENDED" | "TRIAL" = "ACTIVE";
    if (action === "SUSPEND") {
      newStatus = "SUSPENDED";
    } else if (action === "ACTIVATE") {
      newStatus = "ACTIVE";
    } else if (action === "TRIAL") {
      newStatus = "TRIAL";
    }

    const updated = await prisma.establishment.update({
      where: { id: establishmentId },
      data: {
        status: newStatus,
        suspensionReason: newStatus === "SUSPENDED" ? (reason || "Non spécifié") : null
      }
    });

    await prisma.auditLog.create({
      data: {
        tenantId: null,
        action: action === "SUSPEND" ? "ESTABLISHMENT_SUSPENDED" : "ESTABLISHMENT_ACTIVATED",
        entityType: "Establishment",
        entityId: establishmentId,
        details: `Changement de statut pour l'établissement « ${updated.name} » vers ${newStatus}. Motif : ${reason || "Non spécifié"}.`
      }
    });

    return NextResponse.json({ success: true, establishment: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Erreur serveur" }, { status: 500 });
  }
}
