import type { Metadata } from "next";
import Link from "next/link";

import { LiveTrial } from "@/components/LiveTrial";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Essayer avec votre message" };

export default function Page() {
  return (
    <Shell>
      <Link href="/" className="mb-5 inline-block text-sm font-semibold text-petrol lg:hidden">
        ← Accueil
      </Link>
      <LiveTrial />
    </Shell>
  );
}
