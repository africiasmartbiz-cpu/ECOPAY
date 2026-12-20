import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getStudentsFromDb, createStudentInDb } from "@/lib/prisma-repo";
import { validatePhoneNumber } from "@/lib/validators";
import { verifyEmailServerSide } from "@/lib/email-verify";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  // Seuls les rôles d'établissement et le superadmin peuvent accéder
  if (user.role === "PARENT") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search");
  const classId = searchParams.get("classId");

  let tenantId = user.tenantId;
  if (!tenantId && user.role === "SUPER_ADMIN") {
    const firstEst = await prisma.establishment.findFirst({ select: { id: true } });
    tenantId = firstEst?.id || null;
  }

  if (!tenantId) {
    return NextResponse.json({ students: [] });
  }

  try {
    const students = await getStudentsFromDb(tenantId, search, classId);
    return NextResponse.json({ students });
  } catch (error: any) {
    console.error("GET /api/students error:", error);
    return NextResponse.json({ error: "Erreur lors de la récupération des élèves" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  // L'administrateur d'établissement et le directeur peuvent inscrire des élèves
  if (user.role !== "ESTABLISHMENT_ADMIN" && user.role !== "DIRECTOR" && user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Droits insuffisants. Seule la direction ou l'administration peut inscrire un élève." },
      { status: 403 }
    );
  }

  let tenantId = user.tenantId;
  if (!tenantId && user.role === "SUPER_ADMIN") {
    const firstEst = await prisma.establishment.findFirst({ select: { id: true } });
    tenantId = firstEst?.id || null;
  }
  if (!tenantId) {
    return NextResponse.json({ error: "Aucun établissement actif" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { firstName, lastName, gender, birthDate, birthPlace, classId, parentName, parentPhone, parentEmail, address } = body;

    if (!firstName || !lastName || !classId || !parentName || !parentPhone) {
      return NextResponse.json(
        { error: "Veuillez renseigner tous les champs obligatoires (Nom, Prénom, Classe, Parent, Téléphone)." },
        { status: 400 }
      );
    }

    const phoneCheck = validatePhoneNumber(parentPhone, { required: true });
    if (!phoneCheck.valid) {
      return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
    }

    let cleanParentEmail: string | undefined = undefined;
    if (parentEmail && String(parentEmail).trim()) {
      const emailCheck = await verifyEmailServerSide(parentEmail);
      if (!emailCheck.valid) {
        return NextResponse.json({ error: emailCheck.error }, { status: 400 });
      }
      cleanParentEmail = emailCheck.value;
    }

    const newStudent = await createStudentInDb({
      tenantId,
      firstName,
      lastName,
      gender: gender === "F" ? "F" : "M",
      birthDate: birthDate || "2015-01-01",
      birthPlace: birthPlace || "Lomé",
      classId,
      parentName,
      parentPhone: phoneCheck.normalized,
      parentEmail: cleanParentEmail,
      address: address || "Lomé, Togo"
    });

    return NextResponse.json({ success: true, student: newStudent });
  } catch (error: any) {
    console.error("POST /api/students error:", error);
    return NextResponse.json({ error: error.message || "Erreur serveur lors de l'inscription" }, { status: 500 });
  }
}
