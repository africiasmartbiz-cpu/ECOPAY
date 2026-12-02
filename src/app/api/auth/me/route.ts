import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
  }

  let establishment: any = user.tenantId ? db.getEstablishment(user.tenantId) : null;
  if (!establishment && user.tenantId) {
    try {
      establishment = await prisma.establishment.findUnique({
        where: { id: user.tenantId }
      });
    } catch (e) {}
  }

  return NextResponse.json({
    authenticated: true,
    user,
    establishment
  });
}
