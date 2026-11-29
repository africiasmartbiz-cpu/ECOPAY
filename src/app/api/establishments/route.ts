import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    let list: any[] = [];
    try {
      const dbEsts = await prisma.establishment.findMany({
        select: {
          id: true,
          code: true,
          name: true,
          city: true,
          country: true,
          phone: true,
          status: true
        }
      });
      if (dbEsts && dbEsts.length > 0) {
        list = dbEsts;
      }
    } catch (e) {
      console.warn("Prisma fetch establishments failed:", e);
    }

    if (list.length === 0) {
      list = db.getAllEstablishments().map(e => ({
        id: e.id,
        code: e.code,
        name: e.name,
        city: e.city,
        country: e.country,
        phone: e.phone,
        status: e.status
      }));
    }

    return NextResponse.json({ success: true, establishments: list });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Impossible de récupérer les établissements." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN")) {
      return NextResponse.json({ error: "Non autorisé. Action réservée à la direction de l'école." }, { status: 403 });
    }

    const tenantId = user.tenantId;
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé." }, { status: 400 });
    }

    const body = await request.json();
    const { phone, address, city, name } = body;

    const dataToUpdate: any = {};
    if (phone) dataToUpdate.phone = phone.trim();
    if (address) dataToUpdate.address = address.trim();
    if (city) dataToUpdate.city = city.trim();
    if (name) dataToUpdate.name = name.trim();

    // Mettre à jour dans PostgreSQL via Prisma
    let updatedDbEst = null;
    try {
      updatedDbEst = await prisma.establishment.update({
        where: { id: tenantId },
        data: dataToUpdate
      });
    } catch (e) {
      console.warn("Prisma establishment update failed:", e);
    }

    // Mettre à jour dans le store mémoire
    const memEst = db.getEstablishment(tenantId);
    if (memEst) {
      if (phone) memEst.phone = phone.trim();
      if (address) memEst.address = address.trim();
      if (city) memEst.city = city.trim();
      if (name) memEst.name = name.trim();
    }

    return NextResponse.json({
      success: true,
      message: "Coordonnées de l'établissement mises à jour avec succès.",
      establishment: updatedDbEst || memEst
    });
  } catch (error: any) {
    console.error("PATCH establishment error:", error);
    return NextResponse.json({ error: "Erreur lors de la mise à jour." }, { status: 500 });
  }
}
