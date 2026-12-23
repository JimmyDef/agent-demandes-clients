import type { Metadata } from "next";
import Link from "next/link";

import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <Shell>
      <div className="max-w-2xl py-4 sm:py-10">
        <h1 className="text-3xl font-semibold leading-tight text-balance sm:text-5xl sm:leading-[1.1]">
          Cette page n’existe pas.
        </h1>
        <p className="mt-8 text-lg leading-relaxed">
          Le lien est peut-être incomplet. Les messages de la démo sont tous dans la liste.
        </p>
        <Link
          href="/"
          className="mt-9 inline-block rounded-sm bg-petrol px-5 py-3 font-semibold text-white hover:bg-petrol-deep"
        >
          Revenir à l’accueil
        </Link>
      </div>
    </Shell>
  );
}
