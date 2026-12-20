"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { CheckCircle2, ShieldAlert, XCircle, MailCheck, ArrowRight, RefreshCw } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();
  const initialAction = searchParams.get("action") === "deny" ? "deny" : "confirm";

  const [loadingAction, setLoadingAction] = useState<"confirm" | "deny" | null>(null);
  const [status, setStatus] = useState<"idle" | "confirmed" | "denied" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [expiredEmail, setExpiredEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);

  const handleAction = async (action: "confirm" | "deny") => {
    if (!token) return;
    setLoadingAction(action);
    setResendFeedback(null);

    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setStatus("error");
        setMessage(data.error || "Impossible de valider ce lien.");
        if (data.code === "TOKEN_EXPIRED" && data.email) {
          setExpiredEmail(data.email);
        }
        return;
      }

      if (action === "deny" || data.action === "denied") {
        setStatus("denied");
        setMessage(data.message || "Cette demande de création de compte a été annulée.");
      } else {
        setStatus("confirmed");
        setSchoolName(data.schoolName || null);
        setMessage(data.message || "Votre adresse e-mail est confirmée.");
      }
    } catch {
      setStatus("error");
      setMessage("Erreur réseau lors de la confirmation. Veuillez réessayer.");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleResend = async () => {
    if (!expiredEmail) return;
    setResending(true);
    setResendFeedback(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: expiredEmail })
      });
      const data = await res.json();
      setResendFeedback(data.message || data.error || "Demande traitée.");
    } catch {
      setResendFeedback("Erreur réseau lors du renvoi.");
    } finally {
      setResending(false);
    }
  };

  if (!token) {
    return (
      <div className="bg-white rounded-3xl p-8 shadow-xl border border-slate-100 max-w-md w-full text-center">
        <XCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h1 className="text-xl font-black text-[#1E143E] mb-2">Lien de confirmation manquant</h1>
        <p className="text-xs text-slate-600 mb-6">
          Ouvrez le lien reçu dans votre e-mail de confirmation pour activer votre compte ECO & FRAIS.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#5D3CF2] hover:bg-[#4E2DE3] text-white font-bold text-xs transition-all"
        >
          <span>Retour à la connexion</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-2xl shadow-indigo-950/10 border border-slate-100 max-w-lg w-full text-center">
      <div className="flex justify-center mb-4">
        <BrandLogo size="md" showSubtitle={false} />
      </div>

      {status === "idle" && (
        <>
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-[#5D3CF2] flex items-center justify-center mx-auto mb-4">
            <MailCheck className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black text-[#1E143E] tracking-tight mb-2">
            Est-ce bien vous ?
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed mb-6">
            {initialAction === "deny"
              ? "Vous avez indiqué ne pas être à l'origine de cette inscription. Confirmez ci-dessous pour annuler et supprimer cette demande."
              : "Veuillez confirmer que vous êtes bien à l'origine de la création de ce compte établissement sur ECO & FRAIS."}
          </p>

          <div className="space-y-3">
            <button
              type="button"
              disabled={loadingAction !== null}
              onClick={() => handleAction("confirm")}
              className={`w-full py-3.5 px-5 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                initialAction === "confirm"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg"
                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {loadingAction === "confirm"
                  ? "Confirmation en cours..."
                  : "Oui, c'est bien moi — Confirmer mon compte"}
              </span>
            </button>

            <button
              type="button"
              disabled={loadingAction !== null}
              onClick={() => handleAction("deny")}
              className={`w-full py-3 px-5 rounded-2xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                initialAction === "deny"
                  ? "bg-red-600 hover:bg-red-700 text-white shadow-md"
                  : "bg-red-50 hover:bg-red-100 text-red-700 border border-red-200"
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>
                {loadingAction === "deny"
                  ? "Annulation en cours..."
                  : "Non, ce n'est pas moi — Annuler cette inscription"}
              </span>
            </button>
          </div>
        </>
      )}

      {status === "confirmed" && (
        <>
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-black text-[#1E143E] mb-2">Compte confirmé !</h1>
          <p className="text-xs text-slate-600 leading-relaxed mb-6">
            {schoolName ? (
              <>
                Votre établissement <strong>« {schoolName} »</strong> est maintenant activé.{" "}
              </>
            ) : null}
            {message}
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-2xl bg-[#5D3CF2] hover:bg-[#4E2DE3] text-white font-black text-sm shadow-xl transition-all"
          >
            <span>Se connecter à mon espace</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </>
      )}

      {status === "denied" && (
        <>
          <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-black text-[#1E143E] mb-2">Inscription annulée</h1>
          <p className="text-xs text-slate-600 leading-relaxed mb-6">{message}</p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all"
          >
            <span>Retour à l'accueil</span>
          </Link>
        </>
      )}

      {status === "error" && (
        <>
          <div className="w-16 h-16 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-9 h-9" />
          </div>
          <h1 className="text-xl font-black text-[#1E143E] mb-2">Lien non valide</h1>
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl p-3.5 mb-5">
            {message}
          </p>

          {expiredEmail && (
            <div className="mb-4 space-y-2">
              <button
                type="button"
                disabled={resending}
                onClick={handleResend}
                className="w-full py-3 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${resending ? "animate-spin" : ""}`} />
                <span>{resending ? "Envoi en cours..." : `Renvoyer un e-mail à ${expiredEmail}`}</span>
              </button>
              {resendFeedback && (
                <p className="text-[11px] font-semibold text-emerald-700">{resendFeedback}</p>
              )}
            </div>
          )}

          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-all"
          >
            <span>Retour à la connexion</span>
          </Link>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen bg-[#FAF9FD] text-slate-800 flex flex-col items-center justify-center px-4 py-10">
      <Suspense fallback={<div className="text-xs text-slate-400 font-medium">Chargement...</div>}>
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}
