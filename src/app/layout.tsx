import type { Metadata } from "next";
import "./globals.css";
import { ThemeInitializer } from "@/components/ThemeInitializer";

export const metadata: Metadata = {
  title: "ECO & FRAIS — Application de Gestion Scolaire & Recouvrement (Togo & UEMOA)",
  description: "Application professionnelle tout-en-un de gestion scolaire, écolages par tranches, encaissements TMoney/Flooz/Espèces, reçus PDF et relances WhatsApp pour écoles privées.",
  icons: {
    icon: "/logo.jpg?v=2026",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className="min-h-screen antialiased bg-slate-50 text-slate-800">
        <ThemeInitializer />
        {children}
      </body>
    </html>
  );
}
