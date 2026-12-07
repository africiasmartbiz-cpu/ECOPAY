"use client";

import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { SplashScreen } from "@/components/SplashScreen";
import {
  GraduationCap,
  ArrowRight,
  Wallet,
  MessageSquare,
  Receipt,
  Users,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  FileSpreadsheet,
  BarChart3,
  Coins,
  Building2,
  Bell,
  Lock,
  Smartphone,
  Clock
} from "lucide-react";

export default function HomePage() {
  const coreFeatures = [
    {
      icon: FileSpreadsheet,
      accent: "bg-sky-50 text-[#0284c7] border-sky-100",
      title: "Inscriptions & Importation Excel (.xlsx)",
      description:
        "Inscrivez vos élèves un par un ou importez toute une classe en quelques secondes depuis Microsoft Excel ou Google Sheets. Chaque élève reçoit automatiquement son matricule officiel et sa facture de scolarité."
    },
    {
      icon: Coins,
      accent: "bg-indigo-50 text-[#5D3CF2] border-indigo-100",
      title: "Écolages par Tranches & Grilles de Tarifs",
      description:
        "Définissez les montants annuels, mensuels ou par tranches (Maternelle, Primaire, Collège, Lycée) avec dates d'échéance. Le solde dû et le reste à payer par élève sont calculés automatiquement."
    },
    {
      icon: Wallet,
      accent: "bg-emerald-50 text-emerald-600 border-emerald-100",
      title: "Guichet Caisse : Espèces, TMoney & Flooz",
      description:
        "Encaissez les paiements complets ou partiels au guichet ou par Mobile Money (Togocom TMoney & Moov Flooz) avec référence de transaction, protection anti-doublon et suivi de caisse en temps réel."
    },
    {
      icon: Receipt,
      accent: "bg-amber-50 text-amber-600 border-amber-100",
      title: "Reçus Officiels PDF Numérotés",
      description:
        "Chaque encaissement génère instantanément un reçu unique numéroté et infalsifiable (ex : REC-2026-...) prêt à être imprimé ou téléchargé en PDF au guichet comme depuis l'espace parent."
    },
    {
      icon: MessageSquare,
      accent: "bg-teal-50 text-teal-700 border-teal-100",
      title: "Relances WhatsApp en 1 Clic",
      description:
        "Préparez et envoyez des rappels d'échéance, confirmations de versement ou avis d'impayés personnalisés sur WhatsApp, avec possibilité d'inclure les numéros TMoney / Flooz de l'école."
    },
    {
      icon: BarChart3,
      accent: "bg-rose-50 text-rose-600 border-rose-100",
      title: "Tableaux de Bord, Exports Excel & Alertes",
      description:
        "Suivez le taux de recouvrement par classe, consultez la liste des impayés, exportez vos rapports comptables en .xlsx et échangez des alertes ciblées entre Administration, Direction et Caisse."
    }
  ];

  const roleSpaces = [
    {
      badge: "Promoteur / Admin",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
      icon: Building2,
      title: "Administration de l'École",
      points: [
        "Création de l'établissement et gestion sécurisée des profils d'équipe",
        "Personnalisation du logo, des coordonnées et du numéro WhatsApp officiel",
        "Envoi d'alertes ciblées vers la Direction ou la Comptabilité"
      ]
    },
    {
      badge: "Directeur",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
      icon: GraduationCap,
      title: "Console de Direction",
      points: [
        "Supervision financière globale et taux de recouvrement par classe",
        "Configuration des classes, capacités d'accueil et grilles d'écolage",
        "Inscription unitaire ou massive des élèves via le tableur intégré"
      ]
    },
    {
      badge: "Comptable / Caisse",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      icon: Wallet,
      title: "Guichet Caisse & Recouvrement",
      points: [
        "Encaissements rapides en Espèces, TMoney et Flooz avec reçu immédiat",
        "Suivi ciblé des dettes élèves et relances WhatsApp des impayés",
        "Journal de caisse exportable en Excel pour la comptabilité"
      ]
    },
    {
      badge: "Parents & Tuteurs",
      badgeColor: "bg-indigo-100 text-indigo-800 border-indigo-200",
      icon: Smartphone,
      title: "Portail Parents WhatsApp",
      points: [
        "Connexion simple par code WhatsApp lié au dossier de l'élève",
        "Consultation en direct de l'écolage payé et du reste à payer",
        "Téléchargement des reçus PDF et réclamation directe vers la caisse"
      ]
    }
  ];

  const steps = [
    {
      num: "01",
      title: "Créez votre établissement",
      text: "Ouvrez le compte officiel de votre école en 1 minute avec votre e-mail et votre numéro de contact."
    },
    {
      num: "02",
      title: "Configurez classes, équipe & élèves",
      text: "Ajoutez vos profils (Directeur, Comptable), fixez vos tarifs par niveau et importez vos élèves depuis Excel."
    },
    {
      num: "03",
      title: "Encaissez & suivez en temps réel",
      text: "Enregistrez chaque paiement au guichet, remettez le reçu PDF et relancez les échéances sur WhatsApp."
    }
  ];

  return (
    <div className="min-h-screen bg-[#FAF9FD] text-slate-800 flex flex-col justify-between selection:bg-[#5D3CF2] selection:text-white relative overflow-x-hidden">
      {/* Écran d'accueil animé (Splash screen au lancement) */}
      <SplashScreen durationMs={2000} />

      {/* Décors lumineux discrets */}
      <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-sky-400/10 blur-3xl pointer-events-none" />
      <div className="absolute top-32 -right-24 w-96 h-96 rounded-full bg-emerald-400/10 blur-3xl pointer-events-none" />

      {/* 1. Barre de Navigation */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <Link href="/" className="hover:opacity-95 transition-opacity shrink-0">
            <BrandLogo size="md" showSubtitle={true} />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-bold text-slate-600">
            <a href="#features" className="hover:text-[#0284c7] transition-colors">
              Fonctionnalités
            </a>
            <a href="#spaces" className="hover:text-[#0284c7] transition-colors">
              Espaces & Profils
            </a>
            <a href="#steps" className="hover:text-[#0284c7] transition-colors">
              Démarrage rapide
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/parent/login"
              className="px-3 sm:px-4 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px] sm:text-xs transition-all flex items-center gap-1.5 shadow-2xs"
            >
              <span>👨‍👩‍👧 Espace Parents</span>
            </Link>
            <Link
              href="/login"
              className="px-3.5 sm:px-4 py-2 rounded-full bg-[#1E143E] hover:bg-[#5D3CF2] text-white font-bold text-[11px] sm:text-xs shadow-md transition-all flex items-center gap-2"
            >
              <span>Connexion École</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 relative z-10">
        {/* 2. Section Hero : Proposition de valeur claire & immédiate */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Colonne Gauche : Message clair */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-slate-200/80 shadow-xs text-xs font-bold text-[#0284c7]">
                <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>ECO & FRAIS • Solution de Gestion Scolaire & Écolages (Togo & UEMOA)</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-black text-[#1E143E] tracking-tight leading-[1.12]">
                Gérez vos{" "}
                <span className="text-[#0284c7]">inscriptions</span>, vos{" "}
                <span className="text-[#10b981]">écolages</span> et votre caisse sans erreur.
              </h1>

              <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                <strong>ECO & FRAIS</strong> centralise la gestion financière et administrative de votre école :
                inscription des élèves (individuelle ou via Excel), suivi des paiements par tranches en{" "}
                <strong>Espèces, TMoney et Flooz</strong>, reçus PDF officiels, relances{" "}
                <strong>WhatsApp</strong> et accès dédié pour les parents — le tout sauvegardé en temps réel.
              </p>

              {/* Boutons CTA principaux */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  href="/login"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#1E143E] hover:bg-[#5D3CF2] active:scale-95 text-white font-black text-sm shadow-xl transition-all flex items-center justify-center gap-2.5 group"
                >
                  <span>🏫 Accès Établissement (Créer ou Connecter)</span>
                  <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-1 transition-transform" />
                </Link>
                <Link
                  href="/parent/login"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-black text-sm shadow-xl shadow-emerald-600/20 transition-all flex items-center justify-center gap-2.5 group"
                >
                  <span>👨‍👩‍👧 Espace Parents (WhatsApp)</span>
                  <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>

              {/* Points de réassurance concrets */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-2 text-xs font-bold text-slate-600">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  Devise FCFA (XOF) & Togo Mobile Money
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#0284c7]" />
                  Connexion sécurisée par profil
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#5D3CF2]" />
                  Disponible sur Web & Android
                </span>
              </div>
            </div>

            {/* Colonne Droite : Aperçu concret des modules de la plateforme */}
            <div className="lg:col-span-5">
              <div className="bg-[#1E143E] text-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-indigo-900/50 space-y-5 relative overflow-hidden">
                <div className="absolute -right-12 -top-12 w-40 h-40 rounded-full bg-[#0284c7]/20 blur-2xl pointer-events-none" />

                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logo.jpg?v=2026"
                      alt="Logo Eco~frais"
                      className="w-11 h-11 rounded-2xl object-cover border border-white/20 shadow-md"
                    />
                    <div>
                      <p className="text-sm font-black tracking-tight">Ce que l'application fait pour votre école</p>
                      <p className="text-[11px] text-slate-300">Vue synthétique des opérations quotidiennes</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-white">Dossiers Élèves & Facturation Automatique</p>
                      <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                        Chaque élève inscrit reçoit un matricule unique, une classe et un échéancier de scolarité prêt à encaisser.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-white">Caisse Transparente & Reçus PDF</p>
                      <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                        Enregistrez Espèces, TMoney ou Flooz ; le solde restant est recalculé et un reçu PDF officiel est émis.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-white">Suivi Impayés & Liaison Parents WhatsApp</p>
                      <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                        Identifiez les retards en un coup d'œil, relancez par WhatsApp et laissez les parents consulter leurs reçus.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-[11px] text-slate-300 border-t border-white/10">
                  <span>Sauvegarde cloud permanente (PostgreSQL)</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-400/20">
                    Opérationnel 24/7
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Section Fonctionnalités Détaillées */}
        <section id="features" className="bg-white border-y border-slate-200/70 py-14 lg:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2.5">
              <span className="inline-block px-3.5 py-1 rounded-full bg-sky-50 text-[#0284c7] border border-sky-200 text-[11px] font-black uppercase tracking-wider">
                Fonctionnalités Complètes
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-[#1E143E] tracking-tight">
                Tout ce dont votre établissement a besoin au quotidien
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                Fini les cahiers perdus et les erreurs de calcul d'écolage. Chaque module d'ECO & FRAIS a été pensé pour les réalités des écoles au Togo et dans l'espace UEMOA.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {coreFeatures.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="p-6 rounded-3xl bg-[#FAF9FD] border border-slate-200/80 hover:border-[#0284c7]/40 hover:shadow-lg transition-all flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${feat.accent}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <h3 className="text-base font-black text-[#1E143E] leading-snug">
                        {feat.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {feat.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Section Espaces par Profil */}
        <section id="spaces" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 lg:py-20 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <span className="inline-block px-3.5 py-1 rounded-full bg-indigo-50 text-[#5D3CF2] border border-indigo-200 text-[11px] font-black uppercase tracking-wider">
              Organisation & Sécurité
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-[#1E143E] tracking-tight">
              Un espace dédié et sécurisé pour chaque acteur
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              Chaque membre de l'équipe dispose de ses propres identifiants et n'accède qu'aux outils de sa fonction, avec des paramètres personnels indépendants.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {roleSpaces.map((space) => {
              const Icon = space.icon;
              return (
                <div
                  key={space.title}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-slate-100 text-[#1E143E] flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-black text-[#1E143E]">{space.title}</h3>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${space.badgeColor}`}>
                      {space.badge}
                    </span>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-600">
                    {space.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Section Comment démarrer en 3 étapes */}
        <section id="steps" className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="bg-[#1E143E] rounded-3xl p-6 sm:p-10 text-white shadow-2xl space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-emerald-400">
                  Mise en place immédiate
                </p>
                <h2 className="text-2xl sm:text-3xl font-black mt-1">
                  Démarrez votre école en 3 étapes simples
                </h2>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/login"
                  className="px-5 py-2.5 rounded-full bg-[#0284c7] hover:bg-[#0369a1] text-white font-black text-xs transition-all flex items-center gap-2 shadow-lg"
                >
                  <span>Créer un compte école</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/parent/login"
                  className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all border border-white/15"
                >
                  Je suis un parent
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {steps.map((step) => (
                <div
                  key={step.num}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5"
                >
                  <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-black text-xs border border-emerald-400/20">
                    Étape {step.num}
                  </span>
                  <h3 className="text-sm font-black text-white">{step.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 6. Footer */}
      <footer className="py-6 border-t border-slate-200/70 bg-white text-center text-xs text-slate-500 px-4">
        <p className="font-semibold">
          © {new Date().getFullYear()} ECO & FRAIS (Eco~frais) — Plateforme de Gestion Scolaire & Recouvrement (Togo & UEMOA).
        </p>
      </footer>
    </div>
  );
}
