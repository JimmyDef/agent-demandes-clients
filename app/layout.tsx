import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";

import "./globals.css";

const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  // Next ne connaît pas encore les mesures de cette police : pas de repli ajusté.
  adjustFontFallback: false,
});

const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "L’accueil des demandes clients, préparé par un agent",
    template: "%s · Demandes clients",
  },
  description:
    "Un agent lit les demandes des clients, repère ce qui manque et prépare la réponse. Une personne relit et envoie.",
};

export const viewport: Viewport = { themeColor: "#e9eeec" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${atkinson.variable} antialiased`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
