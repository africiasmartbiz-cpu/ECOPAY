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
          logoUrl: true,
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
        logoUrl: e.logoUrl || null,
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

    let tenantId = user.tenantId;
    if (!tenantId && user.role === "SUPER_ADMIN") {
      const firstEst = await prisma.establishment.findFirst({ select: { id: true } });
      tenantId = firstEst?.id || null;
    }
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé." }, { status: 400 });
    }

    const body = await request.json();
    const { phone, address, city, name, logoUrl } = body;

    const dataToUpdate: any = {};
    if (phone !== undefined && phone.trim()) dataToUpdate.phone = phone.trim();
    if (address !== undefined && address.trim()) dataToUpdate.address = address.trim();
    if (city !== undefined && city.trim()) dataToUpdate.city = city.trim();
    if (name !== undefined && name.trim()) dataToUpdate.name = name.trim();

    if (logoUrl !== undefined) {
      if (logoUrl === null || logoUrl === "") {
        dataToUpdate.logoUrl = null;
      } else if (typeof logoUrl === "string") {
        if (logoUrl.length > 600000) {
          return NextResponse.json(
            { error: "L'image est trop volumineuse. Veuillez choisir une photo plus légère." },
            { status: 400 }
          );
        }
        if (!logoUrl.startsWith("data:image/") && !logoUrl.startsWith("https://") && !logoUrl.startsWith("/")) {
          return NextResponse.json(
            { error: "Format d'image invalide." },
            { status: 400 }
          );
        }
        dataToUpdate.logoUrl = logoUrl;
      }
    }

    const updatedDbEst = await prisma.establishment.update({
      where: { id: tenantId },
      data: dataToUpdate
    });

    const memEst = db.getEstablishment(tenantId);
    if (memEst) {
      if (dataToUpdate.phone) memEst.phone = dataToUpdate.phone;
      if (dataToUpdate.address) memEst.address = dataToUpdate.address;
      if (dataToUpdate.city) memEst.city = dataToUpdate.city;
      if (dataToUpdate.name) memEst.name = dataToUpdate.name;
      if (logoUrl !== undefined) memEst.logoUrl = dataToUpdate.logoUrl || undefined;
    }

    return NextResponse.json({
      success: true,
      message: "Paramètres de l'établissement mis à jour avec succès.",
      establishment: updatedDbEst
    });
  } catch (error: any) {
    console.error("PATCH establishment error:", error);
    return NextResponse.json({ error: "Erreur lors de la mise à jour." }, { status: 500 });
  }
}
