import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "PARENT") {
    return NextResponse.json({ error: "Accès strictement réservé à l'espace parent." }, { status: 403 });
  }

  const parentId = user.parentId;
  const tenantId = user.tenantId;

  if (!parentId || !tenantId) {
    return NextResponse.json({ error: "Profil parent non rattaché." }, { status: 400 });
  }

  const children = db.getParentChildren(parentId, tenantId);
  let establishment: any = db.getEstablishment(tenantId);

  // Recherche dans PostgreSQL pour garantir d'avoir l'établissement réel et son numéro de téléphone
  try {
    const dbEst = await prisma.establishment.findUnique({
      where: { id: tenantId }
    });

    if (dbEst) {
      establishment = {
        id: dbEst.id,
        code: dbEst.code,
        name: dbEst.name,
        address: dbEst.address,
        city: dbEst.city,
        country: dbEst.country,
        phone: dbEst.phone || establishment?.phone || "+228 90 12 34 56",
        email: dbEst.email,
        directorName: dbEst.directorName,
        status: dbEst.status,
        currency: dbEst.currency,
        timezone: dbEst.timezone
      };

      // Mettre à jour le cache mémoire
      const memEst = db.getEstablishment(tenantId);
      if (memEst) {
        memEst.phone = establishment.phone;
        memEst.name = establishment.name;
      }
    }

    // Si le numéro de téléphone de l'école est toujours générique, chercher si un compte comptable/caisse ou directeur a renseigné un numéro WhatsApp
    if (!establishment?.phone || establishment.phone.includes("90 12 34 56")) {
      const staffWithPhone = await prisma.user.findFirst({
        where: {
          tenantId,
          phone: { not: null },
          isActive: true
        },
        orderBy: { role: "asc" } // ACCOUNTANT, DIRECTOR, ESTABLISHMENT_ADMIN
      });

      if (staffWithPhone?.phone) {
        establishment.phone = staffWithPhone.phone;
        const memEst = db.getEstablishment(tenantId);
        if (memEst) memEst.phone = staffWithPhone.phone;
      }
    }
  } catch (e) {
    console.warn("Could not fetch establishment from Prisma:", e);
  }

  return NextResponse.json({
    children,
    establishment
  });
}
