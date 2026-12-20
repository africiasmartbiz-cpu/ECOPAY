import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { createSessionToken, COOKIE_NAME, SessionUser } from "@/lib/auth";
import { validatePassword, validatePhoneNumber } from "@/lib/validators";
import { verifyEmailServerSide } from "@/lib/email-verify";

function getCurrentSchoolYearBounds() {
  const now = new Date();
  const y = now.getFullYear();
  const startYear = now.getMonth() >= 7 ? y : y - 1;
  const endYear = startYear + 1;
  return {
    name: `${startYear}-${endYear}`,
    startDate: new Date(`${startYear}-09-15T00:00:00Z`),
    endDate: new Date(`${endYear}-06-30T00:00:00Z`)
  };
}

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
      role 
    } = body;

    const emailCheck = await verifyEmailServerSide(email);
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.error }, { status: 400 });
    }

    const passCheck = validatePassword(password, { minLength: 6 });
    if (!passCheck.valid) {
      return NextResponse.json({ error: passCheck.error }, { status: 400 });
    }

    const phoneCheck = validatePhoneNumber(phone, { required: true });
    if (!phoneCheck.valid) {
      return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
    }

    const cleanEmail = emailCheck.value;
    const cleanPassword = passCheck.value;

    // Gestion intelligente du nom et prénom
    if (fullName && !directorLastName) {
      const parts = fullName.trim().split(" ");
      directorLastName = parts[0] || "Directeur";
      directorFirstName = parts.slice(1).join(" ") || "Responsable";
    }

    const cleanLastName = (directorLastName || "Directeur").trim();
    const cleanFirstName = (directorFirstName || "Principal").trim();
    const cleanSchoolName = (schoolName || `Complexe Scolaire ${cleanLastName}`).trim();
    const cleanPhone = phoneCheck.normalized;
    const cleanCity = (city || "Lomé").trim();
    const assignedRole = role === "ESTABLISHMENT_ADMIN" ? "ESTABLISHMENT_ADMIN" : "DIRECTOR";

    // Hachage sécurisé du mot de passe avec bcrypt
    const hashedPassword = await bcrypt.hash(cleanPassword, 10);

    let establishmentId = `tenant-${Date.now()}`;
    let establishmentCode = `${cleanSchoolName.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, "SCH") || "SCH"}-${Math.floor(100 + Math.random() * 900)}`;
    let userId = `user-${Date.now()}`;

    // Persistance garantie dans Supabase PostgreSQL via Prisma
    try {
      // 1. Vérifier si un compte existe déjà avec cet email
      const existingUser = await prisma.user.findUnique({
        where: { email: cleanEmail },
        include: { establishment: true }
      });

      if (existingUser) {
        return NextResponse.json(
          { error: "Un compte existe déjà avec cette adresse e-mail. Veuillez utiliser l'onglet « Connexion »." },
          { status: 409 }
        );
      }

      // 2. Vérifier si un établissement existe déjà avec cet email (cas orphelin) ou en créer un nouveau
      let newEst = await prisma.establishment.findUnique({
        where: { email: cleanEmail }
      });

      if (!newEst) {
        newEst = await prisma.establishment.create({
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
      }

      establishmentId = newEst.id;
      establishmentCode = newEst.code;

      // 3. Créer l'utilisateur rattaché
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

      // 4. Créer l'année académique courante puis les classes par défaut
      try {
        const yearBounds = getCurrentSchoolYearBounds();
        const acadYear = await prisma.academicYear.create({
          data: {
            tenantId: newEst.id,
            name: yearBounds.name,
            isCurrent: true,
            startDate: yearBounds.startDate,
            endDate: yearBounds.endDate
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
    } catch (dbErr: any) {
      console.error("Prisma persistence error during register:", dbErr);
      return NextResponse.json(
        { error: "Impossible d'enregistrer le compte dans la base de données permanente. Vérifiez la connexion Supabase et réessayez." },
        { status: 503 }
      );
    }

    // Synchronisation directe dans le store mémoire pour disponibilité immédiate
    const memEst = db.getEstablishment(establishmentId);
    if (!memEst) {
      db.establishments.push({
        id: establishmentId,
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
        timezone: "Africa/Lome",
        createdAt: new Date().toISOString()
      });
    } else {
      if (cleanPhone) memEst.phone = cleanPhone;
    }

    const memUser = db.getUserByEmail(cleanEmail);
    if (!memUser) {
      db.users.push({
        id: userId,
        tenantId: establishmentId,
        email: cleanEmail,
        passwordHash: hashedPassword,
        fullName: `${cleanFirstName} ${cleanLastName}`,
        phone: cleanPhone || undefined,
        role: assignedRole,
        isActive: true,
        createdAt: new Date().toISOString()
      });
    } else {
      memUser.passwordHash = hashedPassword;
      memUser.tenantId = establishmentId;
      if (cleanPhone) memUser.phone = cleanPhone;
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

    // Session Cookie pure : n'a PAS de maxAge de 7 jours, expire à la fermeture du navigateur/application
    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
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
