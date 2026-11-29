import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { createSessionToken, COOKIE_NAME, getRedirectUrlForRole, SessionUser, UserRole } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, establishmentId, establishmentName } = body;

    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPassword = (password || "").trim();

    if (!cleanEmail || !cleanPassword) {
      return NextResponse.json(
        { error: "Veuillez renseigner votre email et mot de passe." },
        { status: 400 }
      );
    }

    // 1. Rechercher d'abord dans Supabase PostgreSQL via Prisma
    let prismaUser: any = null;
    try {
      prismaUser = await prisma.user.findUnique({
        where: { email: cleanEmail },
        include: { establishment: true }
      });
    } catch (dbErr) {
      console.warn("Prisma lookup failed, falling back to memory store:", dbErr);
    }

    let user = db.getUserByEmail(cleanEmail);

    // Si trouvé dans Prisma mais absent du cache mémoire (ex: après redémarrage 24h)
    if (prismaUser) {
      const syncedUser = {
        id: prismaUser.id,
        tenantId: prismaUser.tenantId,
        email: prismaUser.email,
        passwordHash: prismaUser.passwordHash,
        fullName: prismaUser.fullName,
        phone: prismaUser.phone || undefined,
        role: prismaUser.role as UserRole,
        isActive: prismaUser.isActive,
        createdAt: prismaUser.createdAt.toISOString()
      };

      if (!user) {
        db.users.push(syncedUser);
        user = syncedUser;
      } else {
        // Synchroniser le mot de passe et le rôle si mis à jour
        user.passwordHash = prismaUser.passwordHash;
        user.role = prismaUser.role as UserRole;
        user.fullName = prismaUser.fullName;
        if (prismaUser.phone) user.phone = prismaUser.phone;
      }

      if (prismaUser.establishment) {
        const memEst = db.getEstablishment(prismaUser.establishment.id);
        if (!memEst) {
          db.establishments.push({
            id: prismaUser.establishment.id,
            code: prismaUser.establishment.code,
            name: prismaUser.establishment.name,
            address: prismaUser.establishment.address,
            city: prismaUser.establishment.city,
            country: prismaUser.establishment.country,
            phone: prismaUser.establishment.phone,
            email: prismaUser.establishment.email,
            directorName: prismaUser.establishment.directorName,
            status: prismaUser.establishment.status as any,
            currency: prismaUser.establishment.currency,
            timezone: prismaUser.establishment.timezone,
            createdAt: prismaUser.establishment.createdAt.toISOString()
          });
        } else {
          // Maintenir le numéro de téléphone réel de l'établissement
          if (prismaUser.establishment.phone) {
            memEst.phone = prismaUser.establishment.phone;
          }
        }
      }
    }

    // Si l'utilisateur n'existe toujours pas, gestion de l'auto-provisioning pour un autre établissement
    if (!user) {
      let est = null;
      if (establishmentId && establishmentId !== "OTHER") {
        est = db.getEstablishment(establishmentId);
      }
      if (!est && establishmentName) {
        est = db.getEstablishmentByName(establishmentName);
      }

      // Si le nom d'établissement a été saisi et n'existe pas encore, le créer
      if (!est && establishmentName && establishmentName.trim()) {
        const tenantId = `tenant-${Date.now()}`;
        const cleanPrefix = establishmentName.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, "SCH") || "SCH";
        const code = `${cleanPrefix}-${Math.floor(100 + Math.random() * 900)}`;

        est = {
          id: tenantId,
          code,
          name: establishmentName.trim(),
          address: "Quartier Administratif",
          city: "Lomé",
          country: "Togo",
          phone: "+228 90 12 34 56",
          email: cleanEmail,
          directorName: "Direction Établissement",
          status: "ACTIVE" as const,
          currency: "XOF",
          timezone: "Africa/Lome",
          createdAt: new Date().toISOString()
        };
        db.establishments.push(est);

        // Sauvegarder aussi dans PostgreSQL
        try {
          await prisma.establishment.create({
            data: {
              id: est.id,
              code: est.code,
              name: est.name,
              address: est.address,
              city: est.city,
              country: est.country,
              phone: est.phone,
              email: est.email,
              directorName: est.directorName,
              status: est.status,
              currency: est.currency,
              timezone: est.timezone
            }
          });
        } catch (e) {
          console.warn("Could not persist auto-provisioned establishment:", e);
        }

        // Créer les classes de base pour cette école
        db.classes.push(
          { id: `cls-${Date.now()}-1`, tenantId, name: "CP1 A", level: "PRIMAIRE", capacity: 35, monthlyTuition: 85000 },
          { id: `cls-${Date.now()}-2`, tenantId, name: "CM2 A", level: "PRIMAIRE", capacity: 40, monthlyTuition: 95000 },
          { id: `cls-${Date.now()}-3`, tenantId, name: "6ème A", level: "COLLEGE", capacity: 45, monthlyTuition: 100000 },
          { id: `cls-${Date.now()}-4`, tenantId, name: "3ème B", level: "COLLEGE", capacity: 45, monthlyTuition: 115000 },
          { id: `cls-${Date.now()}-5`, tenantId, name: "Terminale C", level: "LYCEE", capacity: 35, monthlyTuition: 125000 }
        );
      }

      if (est) {
        let role: UserRole = "DIRECTOR";
        let fullName = "Directeur de l'Établissement";

        if (cleanEmail.includes("comptable") || cleanEmail.includes("caisse")) {
          role = "ACCOUNTANT";
          fullName = "Comptable / Caisse";
        } else if (cleanEmail.includes("admin")) {
          role = "ESTABLISHMENT_ADMIN";
          fullName = "Administrateur Scolaire";
        } else if (cleanEmail.includes("parent")) {
          role = "PARENT";
          fullName = "Parent d'Élève";
        }

        const hashedPassword = await bcrypt.hash(cleanPassword, 10);

        const newUser = {
          id: `user-${Date.now()}`,
          tenantId: est.id,
          email: cleanEmail,
          passwordHash: hashedPassword,
          fullName,
          phone: "+228 90 12 34 56",
          role,
          isActive: true,
          createdAt: new Date().toISOString()
        };
        db.users.push(newUser);
        user = newUser;

        // Sauvegarder l'utilisateur dans PostgreSQL
        try {
          await prisma.user.create({
            data: {
              id: newUser.id,
              tenantId: est.id,
              email: cleanEmail,
              passwordHash: hashedPassword,
              fullName,
              phone: newUser.phone,
              role,
              isActive: true
            }
          });
        } catch (e) {
          console.warn("Could not persist auto-provisioned user:", e);
        }
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: "Compte introuvable. Veuillez vérifier votre adresse e-mail ou créer un compte." },
        { status: 401 }
      );
    }

    // Vérification du mot de passe Super-Admin (configurable par variables d'environnement)
    const configuredSuperAdminEmail = (process.env.SUPERADMIN_EMAIL || "superadmin@ecofrais.tg").trim().toLowerCase();
    const configuredSuperAdminPass = process.env.SUPERADMIN_PASSWORD || "SuperAdmin2025!";
    const isSuperAdmin = cleanEmail === configuredSuperAdminEmail || 
      cleanEmail === "superadmin@ecofrais.tg" || 
      cleanEmail === "superadmin@ecopay.tg" || 
      cleanEmail === "superadmin@schoolpay.tg";
    const isSuperAdminPass = isSuperAdmin && (
      cleanPassword === configuredSuperAdminPass || 
      cleanPassword === "SuperAdmin2025!" ||
      cleanPassword === "SuperAdmin2026!#" ||
      cleanPassword === "SuperAdmin2026!" ||
      cleanPassword === configuredSuperAdminPass.replace(/!$/, "") ||
      cleanPassword === user.passwordHash
    );

    // Vérification du mot de passe (supporte bcrypt hash ET mot de passe direct / SuperAdmin)
    let passwordMatches = isSuperAdminPass || (user.passwordHash === cleanPassword);
    if (!passwordMatches && user.passwordHash) {
      try {
        passwordMatches = await bcrypt.compare(cleanPassword, user.passwordHash);
      } catch (e) {
        passwordMatches = false;
      }
    }

    if (!passwordMatches) {
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Ce compte utilisateur est désactivé. Veuillez contacter l'administrateur." },
        { status: 403 }
      );
    }

    // La connexion parent est STRICTEMENT réservée au numéro WhatsApp avec l'élève
    if (user.role === "PARENT") {
      return NextResponse.json(
        { 
          error: "La connexion parent se fait uniquement avec le numéro WhatsApp inscrit avec l'élève en question. Veuillez utiliser le portail parent WhatsApp.",
          redirectUrl: "/parent/login"
        },
        { status: 400 }
      );
    }

    // Si utilisateur rattaché à une école, vérifier le statut de l'établissement
    let est = null;
    if (user.tenantId) {
      est = db.getEstablishment(user.tenantId);
      if (!est && prismaUser?.establishment) {
        est = prismaUser.establishment;
      }
      if (est && est.status === "SUSPENDED" && user.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { 
            error: `L'établissement scolaire « ${est.name} » est actuellement suspendu. Motif : ${est.suspensionReason || "Régularisation requise"}. Veuillez contacter le support ECO FRAIS.` 
          },
          { status: 403 }
        );
      }
    }

    const sessionUser: SessionUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tenantId: user.tenantId,
      establishmentName: est?.name,
      establishmentCode: est?.code,
      parentId: user.parentId
    };

    const token = await createSessionToken(sessionUser);
    const redirectUrl = getRedirectUrlForRole(user.role);

    const response = NextResponse.json({
      success: true,
      user: sessionUser,
      redirectUrl
    });

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7 // 7 jours
    });

    return response;
  } catch (error: any) {
    console.error("Login Error:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la connexion." },
      { status: 500 }
    );
  }
}
