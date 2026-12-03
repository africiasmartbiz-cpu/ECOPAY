"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Headphones,
  Users,
  GraduationCap,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  MessageSquare,
  ArrowLeft,
  Inbox,
  Menu,
  X,
  Settings
} from "lucide-react";
import { UserRole } from "@/lib/auth";
import { BrandLogo } from "@/components/BrandLogo";

interface SidebarProps {
  role: UserRole;
}

export function Sidebar({ role }: SidebarProps) {
  const pathname = usePathname();
  const currentPath = pathname || "";
  const [mobileOpen, setMobileOpen] = useState(false);

  // Écoute de l'événement déclenché depuis la Navbar sur mobile
  useEffect(() => {
    const handleToggle = () => setMobileOpen(prev => !prev);
    window.addEventListener("toggle-mobile-sidebar", handleToggle);
    return () => window.removeEventListener("toggle-mobile-sidebar", handleToggle);
  }, []);

  // Fermer le tiroir mobile lors d'un changement de page
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Navigation sur mesure selon le profil actif et le chemin actuel
  const getNavItems = () => {
    if (role === "SUPER_ADMIN") {
      return [
        { label: "Vue d'ensemble SaaS", href: "/superadmin", icon: LayoutDashboard },
        { label: "Établissements", href: "/superadmin/establishments", icon: Building2 },
        { label: "Formules & Abonnements", href: "/superadmin/plans", icon: CreditCard },
        { label: "Tickets & Assistance", href: "/superadmin/support", icon: Headphones },
        { label: "Journaux d'Audit", href: "/superadmin/audit", icon: ShieldAlert },
        { label: "Paramètres", href: "/settings", icon: Settings }
      ];
    }

    if (role === "PARENT") {
      return [
        { label: "Mes Enfants", href: "/parent", icon: GraduationCap },
        { label: "Paiements & Reçus", href: "/parent/receipts", icon: Receipt },
        { label: "Paramètres", href: "/settings", icon: Settings }
      ];
    }

    if (currentPath === "/admin" || currentPath === "/admin/staff") {
      return [
        { label: "Tableau de bord (École)", href: "/admin", icon: LayoutDashboard },
        { label: "Équipe & Profils", href: "/admin/staff", icon: Users },
        { label: "Paramètres", href: "/settings", icon: Settings }
      ];
    }

    if (currentPath.startsWith("/admin/profile")) {
      return [
        { label: "Profil Administrateur", href: "/admin/profile", icon: ShieldCheck },
        { label: "Équipe & Profils", href: "/admin/staff", icon: Users },
        { label: "Paramètres", href: "/settings", icon: Settings },
        { label: "← Tableau de bord (École)", href: "/admin", icon: ArrowLeft }
      ];
    }

    if (currentPath.startsWith("/director") || role === "DIRECTOR") {
      return [
        { label: "Tableau de bord (Directeur)", href: "/director", icon: LayoutDashboard },
        { label: "Boîte de Messagerie (Directeur)", href: "/director/messages", icon: Inbox },
        { label: "Équipe & Profils", href: "/admin/staff", icon: Users },
        { label: "Paramètres", href: "/settings", icon: Settings },
        { label: "← Présentation École", href: "/admin", icon: ArrowLeft }
      ];
    }

    if (currentPath.startsWith("/accounting") || role === "ACCOUNTANT") {
      return [
        { label: "Guichet Caisse", href: "/accounting", icon: Wallet },
        { label: "Paiements Récents", href: "/accounting/payments", icon: Receipt },
        { label: "Impayés & Relances WhatsApp", href: "/accounting/debts", icon: MessageSquare },
        { label: "Boîte de Messagerie (Comptable)", href: "/accounting/messages", icon: Inbox },
        { label: "Paramètres", href: "/settings", icon: Settings },
        { label: "← Présentation École", href: "/admin", icon: ArrowLeft }
      ];
    }

    return [
      { label: "Tableau de bord (École)", href: "/admin", icon: LayoutDashboard },
      { label: "Équipe & Profils", href: "/admin/staff", icon: Users },
      { label: "Paramètres", href: "/settings", icon: Settings }
    ];
  };

  const navItems = getNavItems();

  const renderNavLinks = () => (
    <div className="space-y-1">
      <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
        Menu Principal
      </p>
      {navItems.map(item => {
        const isActive = pathname === item.href;
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
              isActive
                ? "bg-[#0284c7] text-white shadow-lg shadow-sky-600/30 font-extrabold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white active:scale-98"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );

  const renderFooterNote = () => (
    <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-xs text-slate-400">
      <p className="font-semibold text-slate-200 mb-1 flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
        Plateforme Togo (XOF)
      </p>
      <p className="text-[11px] leading-relaxed">
        Support Mobile Money : TMoney & Flooz intégrés au guichet.
      </p>
    </div>
  );

  return (
    <>
      {/* 1. SIDEBAR DESKTOP (Visible uniquement sur écrans moyens et grands md:) */}
      <aside className="hidden md:flex w-64 bg-[#14213D] text-white flex-shrink-0 min-h-[calc(100vh-4rem)] flex-col justify-between py-6 px-4">
        {renderNavLinks()}
        {renderFooterNote()}
      </aside>

      {/* 2. BOUTON FLOTTANT MENU SUR MOBILE (Version portable ultra-ergonomique) */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Ouvrir le menu de navigation"
        className="md:hidden fixed bottom-6 left-6 z-40 bg-[#0284c7] hover:bg-[#0369a1] text-white font-extrabold text-xs px-4 py-3 rounded-full shadow-2xl shadow-sky-900/50 flex items-center gap-2 border border-white/20 active:scale-95 transition-all cursor-pointer backdrop-blur-sm"
      >
        <Menu className="w-4 h-4 text-white" />
        <span>Menu</span>
      </button>

      {/* 3. TIROIR MODAL SUR MOBILE (Ne compresse pas le tableau de bord) */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex animate-in fade-in duration-200">
          {/* Arrière-plan sombre semi-transparent */}
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />

          {/* Tiroir coulissant depuis la gauche */}
          <div className="relative w-72 max-w-[85vw] bg-[#14213D] text-white h-full flex flex-col justify-between p-5 shadow-2xl z-10 animate-in slide-in-from-left duration-250">
            <div>
              {/* En-tête du tiroir avec Logo et bouton Fermer */}
              <div className="flex items-center justify-between pb-5 mb-4 border-b border-slate-800">
                <BrandLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Fermer le menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {renderNavLinks()}
            </div>

            {renderFooterNote()}
          </div>
        </div>
      )}
    </>
  );
}
