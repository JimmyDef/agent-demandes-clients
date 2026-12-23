import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RequestView } from "@/components/RequestView";
import { Shell } from "@/components/Shell";
import type { AgentRun } from "@/lib/agent";
import { EXAMPLES } from "@/lib/messages";
import { costOf } from "@/lib/pricing";
import { RECORDINGS } from "@/lib/recordings";

const RECEIVED = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

const DOLLARS = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 2,
});

/** Huit messages et pas un de plus : toute autre adresse est une vraie page 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return EXAMPLES.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/demandes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const example = EXAMPLES.find((entry) => entry.id === id);
  return { title: example ? `${example.subject}, ${example.sender}` : "Message introuvable" };
}

export default async function Page({ params }: PageProps<"/demandes/[id]">) {
  const { id } = await params;
  const example = EXAMPLES.find((entry) => entry.id === id);
  const run = RECORDINGS.runs[id];
  if (!example || !run) notFound();

  return (
    <Shell activeId={id}>
      <RequestView
        key={id}
        example={example}
        run={run}
        received={RECEIVED.format(new Date(example.receivedAt))}
        cost={describeCost(run)}
      />
    </Shell>
  );
}

function describeCost(run: AgentRun): string | null {
  const cost = costOf(run.model, run.usage);
  return cost === null
    ? null
    : `${run.usage.turns} ${run.usage.turns > 1 ? "échanges" : "échange"} avec le modèle, ${DOLLARS.format(cost)} au total.`;
}
