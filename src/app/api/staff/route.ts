import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@/lib/auth";
import { validatePassword, validatePhoneNumber } from "@/lib/validators";
import { verifyEmailServerSide } from "@/lib/email-verify";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé. Veuillez vous connecter." }, { status: 401 });
    }

    const tenantId = user.tenantId || (user.role === "SUPER_ADMIN" ? (db.establishments[0]?.id || null) : null);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé." }, { status: 400 });
    }

    // 1. Récupération prioritaire depuis PostgreSQL via Prisma
    let staffList: any[] = [];
    try {
      const dbUsers = await prisma.user.findMany({
        where: { tenantId },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true
        },
        orderBy: { createdAt: "desc" }
      });

      if (dbUsers && dbUsers.length > 0) {
        staffList = dbUsers.map(u => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          role: u.role,
          isActive: u.isActive,
          createdAt: u.createdAt.toISOString()
        }));
      }
    } catch (e) {
      console.warn("Prisma fetch staff failed, using memory store:", e);
    }

    // 2. Si Prisma est vide (ou en mode hors-ligne), utiliser le store mémoire
    if (staffList.length === 0) {
      staffList = db.getStaff(tenantId).map(u => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt
      }));
    }

    return NextResponse.json({ success: true, staff: staffList });
  } catch (error) {
    console.error("GET staff error:", error);
    return NextResponse.json({ error: "Erreur serveur lors de la récupération de l'équipe." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Non autorisé. Session expirée." }, { status: 401 });
    }

    // Sécurité stricte : Seuls le promoteur (ESTABLISHMENT_ADMIN), le directeur ou le super admin peuvent créer des profils
    if (currentUser.role !== "ESTABLISHMENT_ADMIN" && currentUser.role !== "DIRECTOR" && currentUser.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Action non autorisée. Seule la direction ou l'administrateur peut créer des profils d'équipe." },
        { status: 403 }
      );
    }

    const tenantId = currentUser.tenantId || (currentUser.role === "SUPER_ADMIN" ? (db.establishments[0]?.id || null) : null);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé." }, { status: 400 });
    }

    const body = await request.json();
    const { fullName, email, password, phone, role } = body;

    // Validation stricte des champs obligatoires côté serveur
    const cleanFullName = (fullName || "").trim();
    if (!cleanFullName) {
      return NextResponse.json({ error: "Veuillez renseigner le nom complet du collaborateur." }, { status: 400 });
    }

    const emailCheck = await verifyEmailServerSide(email);
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.error }, { status: 400 });
    }

    const passCheck = validatePassword(password, { minLength: 6 });
    if (!passCheck.valid) {
      return NextResponse.json({ error: passCheck.error }, { status: 400 });
    }

    const phoneCheck = validatePhoneNumber(phone, { required: false });
    if (!phoneCheck.valid) {
      return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
    }

    const cleanEmail = emailCheck.value;
    const cleanPassword = passCheck.value;
    const cleanPhone = phoneCheck.normalized;

    // Restriction stricte des rôles autorisés (Impossible d'escalader vers SUPER_ADMIN)
    const allowedRoles: UserRole[] = ["DIRECTOR", "ACCOUNTANT", "ESTABLISHMENT_ADMIN"];
    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: "Rôle non valide. Choisissez uniquement Directeur, Comptable ou Administrateur." },
        { status: 400 }
      );
    }

    // Hachage cryptographique du mot de passe avec bcrypt
    const hashedPassword = await bcrypt.hash(cleanPassword, 10);

    let createdUser: any = null;

    // Persistance dans PostgreSQL
    try {
      // Vérifier si l'email existe déjà dans la base
      const existing = await prisma.user.findUnique({
        where: { email: cleanEmail }
      });

      if (existing) {
        if (existing.tenantId === tenantId) {
          // Mise à jour sécurisée du profil au sein du même établissement
          const updated = await prisma.user.update({
            where: { id: existing.id },
            data: {
              fullName: cleanFullName,
              role,
              passwordHash: hashedPassword,
              phone: cleanPhone || existing.phone,
              isActive: true
            }
          });
          createdUser = updated;
        } else {
          return NextResponse.json(
            { error: "Cette adresse e-mail est déjà associée à un autre compte." },
            { status: 400 }
          );
        }
      } else {
        // Création du nouvel utilisateur dans PostgreSQL
        const newUser = await prisma.user.create({
          data: {
            email: cleanEmail,
            passwordHash: hashedPassword,
            fullName: cleanFullName,
            phone: cleanPhone || null,
            role,
            tenantId,
            isActive: true,
            emailVerified: true,
            emailVerifiedAt: new Date()
          }
        });
        createdUser = newUser;
      }
    } catch (dbErr) {
      console.error("Prisma staff creation error:", dbErr);
      return NextResponse.json(
        { error: "Impossible d'enregistrer ce profil de manière permanente dans la base de données. Vérifiez la connexion Supabase." },
        { status: 503 }
      );
    }

    // Synchronisation en mémoire pour cohérence instantanée
    const memResult = db.createStaffMember(tenantId, {
      fullName: cleanFullName,
      email: cleanEmail,
      password: cleanPassword,
      phone: cleanPhone || "+228 90 12 34 56",
      role
    });

    if (createdUser && memResult.user) {
      memResult.user.id = createdUser.id;
      memResult.user.passwordHash = hashedPassword;
      if (cleanPhone) memResult.user.phone = cleanPhone;
    }

    const finalUser = createdUser || memResult.user;

    return NextResponse.json({
      success: true,
      message: `Profil « ${cleanFullName} » créé et sécurisé avec succès.`,
      user: {
        id: finalUser?.id,
        fullName: cleanFullName,
        email: cleanEmail,
        phone: cleanPhone,
        role,
        isActive: true
      }
    });
  } catch (error: any) {
    console.error("POST staff error:", error);
    return NextResponse.json({ error: error?.message || "Erreur serveur lors de la création du profil." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Non autorisé. Session expirée." }, { status: 401 });
    }

    if (currentUser.role !== "ESTABLISHMENT_ADMIN" && currentUser.role !== "DIRECTOR" && currentUser.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Non autorisé." }, { status: 403 });
    }

    const tenantId = currentUser.tenantId || (currentUser.role === "SUPER_ADMIN" ? (db.establishments[0]?.id || null) : null);
    if (!tenantId) {
      return NextResponse.json({ error: "Aucun établissement associé." }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("id");
    if (!userId) {
      return NextResponse.json({ error: "ID du profil manquant." }, { status: 400 });
    }

    // Sécurité : Interdire l'auto-suppression
    if (userId === currentUser.id) {
      return NextResponse.json(
        { error: "Vous ne pouvez pas supprimer votre propre profil administrateur actif." },
        { status: 400 }
      );
    }

    // Suppression dans PostgreSQL
    try {
      await prisma.user.deleteMany({
        where: { id: userId, tenantId }
      });
    } catch (e) {
      console.warn("Prisma delete failed:", e);
    }

    // Suppression dans le store mémoire
    const success = db.deleteStaffMember(tenantId, userId);

    return NextResponse.json({ success: true, message: "Profil supprimé avec succès." });
  } catch (error) {
    console.error("DELETE staff error:", error);
    return NextResponse.json({ error: "Erreur serveur lors de la suppression du profil." }, { status: 500 });
  }
}
