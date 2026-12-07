"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Sidebar } from "@/components/Sidebar";
import {
  Settings,
  Sun,
  Moon,
  Camera,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Building2,
  ArrowLeft,
  Save,
  Palette
} from "lucide-react";
import { SessionUser, getRoleBadgeLabel } from "@/lib/auth";
import { apiFetch, requireSessionUser } from "@/lib/api-client";
import { applyThemeForUser, getSavedThemeForUser, AppTheme } from "@/components/ThemeInitializer";

/**
 * Redimensionne et compresse l'image sélectionnée côté navigateur (max 320x320)
 * afin de garantir un chargement rapide et un stockage fiable dans PostgreSQL.
 */
function compressImageToDataUrl(file: File, maxSize = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire le fichier image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format d'image non reconnu."));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height >= width && height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponible."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
        resolve(canvas.toDataURL(outputType, 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<AppTheme>("light");

  // Paramètres établissement (réservés à la Direction / Administration)
  const [schoolName, setSchoolName] = useState("");
  const [schoolCity, setSchoolCity] = useState("");
  const [schoolPhone, setSchoolPhone] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const user = await requireSessionUser("/login");
        if (!user) return;
        setCurrentUser(user);
        setTheme(getSavedThemeForUser(user));

        const canEdit =
          user.role === "ESTABLISHMENT_ADMIN" ||
          user.role === "DIRECTOR" ||
          user.role === "SUPER_ADMIN";

        if (canEdit) {
          const meRes = await apiFetch("/api/auth/me");
          if (meRes.ok) {
            const meData = await meRes.json();
            const est = meData?.establishment;
            if (est) {
              setSchoolName(est.name || "");
              setSchoolCity(est.city || "");
              setSchoolPhone(est.phone || "");
              setLogoUrl(est.logoUrl || null);
            }
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  const canEditEstablishment =
    currentUser?.role === "ESTABLISHMENT_ADMIN" ||
    currentUser?.role === "DIRECTOR" ||
    currentUser?.role === "SUPER_ADMIN";

  const roleInfo = currentUser ? getRoleBadgeLabel(currentUser.role) : { label: "Espace de travail" };

  const handleThemeSelect = (selected: AppTheme) => {
    if (!currentUser) return;
    setTheme(selected);
    applyThemeForUser(currentUser, selected);
    setSuccessMsg(
      selected === "dark"
        ? `Mode Sombre activé uniquement pour votre section (${roleInfo.label}) !`
        : `Mode Clair activé uniquement pour votre section (${roleInfo.label}) !`
    );
    setTimeout(() => setSuccessMsg(null), 2500);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const compressed = await compressImageToDataUrl(file, 320);
      setLogoUrl(compressed);
      await handleSaveEstablishment(compressed);
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors du traitement de l'image.");
    }
  };

  const handleSaveEstablishment = async (overrideLogo?: string | null) => {
    if (!canEditEstablishment) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    const logoToSave = overrideLogo !== undefined ? overrideLogo : logoUrl;

    try {
      const res = await apiFetch("/api/establishments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: schoolName.trim() || undefined,
          city: schoolCity.trim() || undefined,
          phone: schoolPhone.trim() || undefined,
          logoUrl: logoToSave
        })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Erreur lors de l'enregistrement.");
      }

      if (overrideLogo !== undefined) {
        setLogoUrl(overrideLogo);
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("ecofrais-logo-updated", {
            detail: { logoUrl: logoToSave, name: schoolName.trim() }
          })
        );
      }

      setSuccessMsg("Photo et paramètres de l'établissement enregistrés dans Supabase !");
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur technique lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm font-semibold text-slate-500">Chargement des paramètres...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar user={currentUser} />

      <div className="flex flex-1">
        <Sidebar role={currentUser.role} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 overflow-y-auto max-w-5xl">
          {/* En-tête */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-[#5D3CF2] text-xs font-bold mb-2 border border-indigo-200">
                <Settings className="w-3.5 h-3.5" />
                <span>Paramètres personnels • {roleInfo.label}</span>
              </div>
              <h1 className="text-2xl lg:text-3xl font-black text-[#14213D] tracking-tight">
                Paramètres de votre Espace
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {canEditEstablishment
                  ? "Réglez l'apparence de votre espace de travail et la photo de profil de l'établissement."
                  : `Réglez l'apparence (Clair ou Sombre) uniquement pour votre section ${roleInfo.label}.`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-2xl border border-slate-200 shadow-xs cursor-pointer transition-all self-start sm:self-auto"
            >
              <ArrowLeft className="w-4 h-4 text-[#5D3CF2]" />
              <span>Retour</span>
            </button>
          </div>

          {successMsg && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ================================================================= */}
          {/* SECTION 1 : COULEUR DE L'ESPACE DE TRAVAIL (CLAIR OU SOMBRE)      */}
          {/* ================================================================= */}
          <section className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <span className="p-2 bg-indigo-50 text-[#5D3CF2] rounded-xl">
                <Palette className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-[#14213D]">
                  Couleur & Apparence — Section {roleInfo.label}
                </h2>
                <p className="text-xs text-slate-500">
                  Ce choix s'applique exclusivement à votre section de travail et n'affecte pas les autres profils.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Carte Mode Clair */}
              <button
                type="button"
                onClick={() => handleThemeSelect("light")}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                  theme === "light"
                    ? "border-[#5D3CF2] bg-indigo-50/40 shadow-md"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                    <Sun className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-black text-sm text-[#14213D]">Mode Clair</p>
                    <p className="text-[11px] text-slate-500">Fond lumineux classique pour votre espace</p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    theme === "light" ? "border-[#5D3CF2] bg-[#5D3CF2]" : "border-slate-300"
                  }`}
                >
                  {theme === "light" && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
              </button>

              {/* Carte Mode Sombre */}
              <button
                type="button"
                onClick={() => handleThemeSelect("dark")}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                  theme === "dark"
                    ? "border-[#5D3CF2] bg-slate-900/90 text-white shadow-md"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-800 text-sky-400 flex items-center justify-center shrink-0 border border-slate-700">
                    <Moon className="w-6 h-6" />
                  </div>
                  <div>
                    <p className={`font-black text-sm ${theme === "dark" ? "text-white" : "text-[#14213D]"}`}>
                      Mode Sombre
                    </p>
                    <p className={`text-[11px] ${theme === "dark" ? "text-slate-300" : "text-slate-500"}`}>
                      Interface nocturne uniquement dans votre section
                    </p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    theme === "dark" ? "border-[#5D3CF2] bg-[#5D3CF2]" : "border-slate-300"
                  }`}
                >
                  {theme === "dark" && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
              </button>
            </div>
          </section>

          {/* ================================================================= */}
          {/* SECTION 2 : PHOTO DE PROFIL DE L'ÉTABLISSEMENT (ADMIN / DIR UNIQUEMENT) */}
          {/* ================================================================= */}
          {currentUser.tenantId && canEditEstablishment && (
            <section className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Building2 className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-black text-[#14213D]">
                    Photo de Profil de l'Établissement
                  </h2>
                  <p className="text-xs text-slate-500">
                    Ajoutez ou modifiez le logo / la photo officielle affichée pour votre école.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative w-28 h-28 rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={schoolName || "Photo établissement"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-slate-400">
                      <Building2 className="w-10 h-10 mb-1" />
                      <span className="text-[10px] font-bold">Aucune photo</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-3 text-center sm:text-left">
                  <div>
                    <p className="text-sm font-black text-[#14213D]">
                      {schoolName || currentUser.establishmentName || "Mon Établissement"}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Formats acceptés : JPG, PNG, WebP. L'image est automatiquement optimisée avant sauvegarde.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-[#5D3CF2] font-bold text-xs rounded-xl border border-indigo-200 cursor-pointer transition-all"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Choisir une photo</span>
                    </button>

                    {logoUrl && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveEstablishment(null)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white font-bold text-xs rounded-xl border border-rose-200 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Retirer la photo</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nom de l'école :</label>
                    <input
                      type="text"
                      value={schoolName}
                      onChange={e => setSchoolName(e.target.value)}
                      placeholder="Nom officiel"
                      className="w-full p-2.5 border border-slate-200 rounded-xl font-semibold outline-none focus:ring-2 focus:ring-[#5D3CF2]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ville :</label>
                    <input
                      type="text"
                      value={schoolCity}
                      onChange={e => setSchoolCity(e.target.value)}
                      placeholder="Ex: Lomé"
                      className="w-full p-2.5 border border-slate-200 rounded-xl font-semibold outline-none focus:ring-2 focus:ring-[#5D3CF2]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Téléphone / WhatsApp :</label>
                    <input
                      type="tel"
                      value={schoolPhone}
                      onChange={e => setSchoolPhone(e.target.value)}
                      placeholder="+228 ..."
                      className="w-full p-2.5 border border-slate-200 rounded-xl font-mono font-semibold outline-none focus:ring-2 focus:ring-[#5D3CF2]"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveEstablishment()}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#5D3CF2] hover:bg-[#4B2CE0] text-white font-black text-xs rounded-2xl shadow-lg btn-glow-purple cursor-pointer transition-all disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? "Enregistrement..." : "Enregistrer les Paramètres"}</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
