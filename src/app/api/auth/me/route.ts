import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
  }

  let establishment: any = null;
  if (user.tenantId) {
    // Priorité absolue à PostgreSQL pour récupérer logoUrl, nom, téléphone et statut à jour
    try {
      establishment = await prisma.establishment.findUnique({
        where: { id: user.tenantId }
      });
    } catch (e) {}

    if (!establishment) {
      establishment = db.getEstablishment(user.tenantId);
    }
  }

  return NextResponse.json({
    authenticated: true,
    user,
    establishment
  });
}
