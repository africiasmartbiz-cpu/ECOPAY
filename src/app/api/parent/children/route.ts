import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getParentChildrenFromDb } from "@/lib/prisma-repo";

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

  let children: any[] = [];
  let establishment: any = null;

  try {
    children = await getParentChildrenFromDb(parentId, tenantId);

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
        phone: dbEst.phone || "",
        email: dbEst.email,
        directorName: dbEst.directorName,
        status: dbEst.status,
        currency: dbEst.currency,
        timezone: dbEst.timezone
      };
    }

    if (!establishment?.phone || establishment.phone.includes("90 12 34 56")) {
      const staffWithPhone = await prisma.user.findFirst({
        where: {
          tenantId,
          phone: { not: null },
          isActive: true
        },
        orderBy: { role: "asc" }
      });

      if (staffWithPhone?.phone && establishment) {
        establishment.phone = staffWithPhone.phone;
      }
    }
  } catch (e) {
    console.error("Could not fetch parent children/establishment from Prisma:", e);
  }

  return NextResponse.json({
    children,
    establishment
  });
}
