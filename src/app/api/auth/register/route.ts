import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { createSessionToken, COOKIE_NAME, SessionUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let { 
      schoolName, 
      directorFirstName, 
      directorLastName, 
      fullName,
      email, 
      password, 
      phone, 
      city, 
      planCode,
      billingCycle,
      role 
    } = body;

    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPassword = (password || "").trim();

    if (!cleanEmail || !cleanPassword) {
      return NextResponse.json(
        { error: "Veuillez renseigner au moins votre adresse e-mail et un mot de passe." },
        { status: 400 }
      );
    }

    if (cleanPassword.length < 6) {
      return NextResponse.json(
        { error: "Le mot de passe doit comporter au moins 6 caractères pour sécuriser votre compte." },
        { status: 400 }
      );
    }

    // Gestion intelligente du nom et prénom
    if (fullName && !directorLastName) {
      const parts = fullName.trim().split(" ");
      directorLastName = parts[0] || "Directeur";
      directorFirstName = parts.slice(1).join(" ") || "Responsable";
    }

    const cleanLastName = (directorLastName || "Directeur").trim();
    const cleanFirstName = (directorFirstName || "Principal").trim();
    const cleanSchoolName = (schoolName || `Complexe Scolaire ${cleanLastName}`).trim();
    const cleanPhone = (phone || "").trim();
    const cleanCity = (city || "Lomé").trim();
    const assignedRole = role === "ESTABLISHMENT_ADMIN" ? "ESTABLISHMENT_ADMIN" : "DIRECTOR";

    // Hachage sécurisé du mot de passe avec bcrypt
    const hashedPassword = await bcrypt.hash(cleanPassword, 10);

    let establishmentId = `tenant-${Date.now()}`;
    let establishmentCode = `${cleanSchoolName.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, "SCH") || "SCH"}-${Math.floor(100 + Math.random() * 900)}`;
    let userId = `user-${Date.now()}`;
    let savedInPrisma = false;

    // Persistance dans Supabase PostgreSQL via Prisma
    try {
      // Vérifier si un compte existe déjà avec cet email
      const existingUser = await prisma.user.findUnique({
        where: { email: cleanEmail },
        include: { establishment: true }
      });

      if (existingUser) {
        // Mettre à jour le mot de passe et récupérer l'établissement
        const updated = await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            passwordHash: hashedPassword,
            fullName: `${cleanFirstName} ${cleanLastName}`,
            phone: cleanPhone || existingUser.phone,
            role: assignedRole,
            isActive: true
          },
          include: { establishment: true }
        });

        userId = updated.id;
        if (updated.establishment) {
          establishmentId = updated.establishment.id;
          establishmentCode = updated.establishment.code;
          // Mettre à jour le téléphone de l'école s'il a été renseigné
          if (cleanPhone) {
            await prisma.establishment.update({
              where: { id: updated.establishment.id },
              data: { phone: cleanPhone }
            });
            updated.establishment.phone = cleanPhone;
          }
        }
        savedInPrisma = true;
      } else {
        // Créer l'établissement dans PostgreSQL
        const newEst = await prisma.establishment.create({
          data: {
            code: establishmentCode,
            name: cleanSchoolName,
            address: "Quartier Administratif",
            city: cleanCity,
            country: "Togo",
            phone: cleanPhone || "+228 90 12 34 56",
            email: cleanEmail,
            directorName: `${cleanFirstName} ${cleanLastName}`,
            status: "ACTIVE",
            currency: "XOF",
            timezone: "Africa/Lome"
          }
        });

        establishmentId = newEst.id;
        establishmentCode = newEst.code;

        // Créer l'utilisateur rattaché
        const newUser = await prisma.user.create({
          data: {
            email: cleanEmail,
            passwordHash: hashedPassword,
            fullName: `${cleanFirstName} ${cleanLastName}`,
            phone: cleanPhone || "+228 90 12 34 56",
            role: assignedRole,
            tenantId: newEst.id,
            isActive: true
          }
        });

        userId = newUser.id;
        savedInPrisma = true;

        // Créer l'année académique courante puis les classes par défaut
        try {
          const acadYear = await prisma.academicYear.create({
            data: {
              tenantId: newEst.id,
              name: "2024-2025",
              isCurrent: true,
              startDate: new Date("2024-09-15T00:00:00Z"),
              endDate: new Date("2025-06-30T00:00:00Z")
            }
          });

          await prisma.class.createMany({
            data: [
              { tenantId: newEst.id, academicYearId: acadYear.id, name: "CP1 A", level: "PRIMAIRE", capacity: 35, monthlyTuition: 85000 },
              { tenantId: newEst.id, academicYearId: acadYear.id, name: "CM2 A", level: "PRIMAIRE", capacity: 40, monthlyTuition: 95000 },
              { tenantId: newEst.id, academicYearId: acadYear.id, name: "6ème A", level: "COLLEGE", capacity: 45, monthlyTuition: 100000 },
              { tenantId: newEst.id, academicYearId: acadYear.id, name: "3ème B", level: "COLLEGE", capacity: 45, monthlyTuition: 115000 },
              { tenantId: newEst.id, academicYearId: acadYear.id, name: "Terminale C", level: "LYCEE", capacity: 35, monthlyTuition: 125000 }
            ]
          });
        } catch (e) {
          console.warn("Classes par défaut ignorées:", e);
        }
      }
    } catch (dbErr) {
      console.error("Prisma persistence error during register:", dbErr);
    }

    // Synchronisation dans le store mémoire pour disponibilité immédiate
    const memResult = db.registerSchool({
      schoolName: cleanSchoolName,
      directorFirstName: cleanFirstName,
      directorLastName: cleanLastName,
      email: cleanEmail,
      password: cleanPassword,
      phone: cleanPhone || "+228 90 12 34 56",
      city: cleanCity,
      planCode: planCode || "MONTHLY",
      billingCycle: billingCycle || (planCode === "YEARLY" ? "YEARLY" : "MONTHLY"),
      role: assignedRole
    });

    // Mettre à jour l'ID et le téléphone dans le store mémoire si Prisma a généré des IDs
    if (savedInPrisma && memResult.establishment && memResult.user) {
      memResult.establishment.id = establishmentId;
      memResult.establishment.code = establishmentCode;
      if (cleanPhone) memResult.establishment.phone = cleanPhone;
      memResult.user.id = userId;
      memResult.user.tenantId = establishmentId;
      if (cleanPhone) memResult.user.phone = cleanPhone;
      memResult.user.passwordHash = hashedPassword;
    }

    const sessionUser: SessionUser = {
      id: userId,
      email: cleanEmail,
      fullName: `${cleanFirstName} ${cleanLastName}`,
      role: assignedRole,
      tenantId: establishmentId,
      establishmentName: cleanSchoolName,
      establishmentCode: establishmentCode
    };

    const token = await createSessionToken(sessionUser);
    const redirectUrl = assignedRole === "DIRECTOR" ? "/director" : "/admin";

    const response = NextResponse.json({
      success: true,
      user: sessionUser,
      establishment: {
        id: establishmentId,
        code: establishmentCode,
        name: cleanSchoolName,
        phone: cleanPhone || "+228 90 12 34 56"
      },
      redirectUrl
    });

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7
    });

    return response;
  } catch (error: any) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la création de l'établissement." },
      { status: 500 }
    );
  }
}
