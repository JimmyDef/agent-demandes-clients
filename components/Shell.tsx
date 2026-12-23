import Link from "next/link";

import { COMPANY } from "@/lib/company";
import { EXAMPLES } from "@/lib/messages";
import { RECORDINGS } from "@/lib/recordings";
import { KIND_LABELS } from "@/lib/ticket";

import { Inbox, type InboxEntry } from "./Inbox";

const TIME = new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: "Europe/Paris" });

const ENTRIES: InboxEntry[] = EXAMPLES.map(({ id, sender, subject, receivedAt }) => {
  const run = RECORDINGS.runs[id];
  const ticket = run?.status === "ready" ? run.ticket : null;
  return {
    id,
    sender,
    subject,
    time: TIME.format(new Date(receivedAt)),
    kind: ticket ? KIND_LABELS[ticket.kind] : "À traiter à la main",
    isUrgent: ticket?.urgency === "now",
  };
});

/** Le cadre commun : la pile de messages à gauche, le travail à droite. Sur téléphone, l'un ou l'autre. */
export function Shell({ activeId, children }: { activeId?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[100rem] flex-col lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside
        className={`border-line lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto lg:border-r lg:pb-8 ${
          activeId ? "hidden" : "order-2 border-t pb-10 lg:order-none lg:border-t-0"
        }`}
      >
        <Link href="/" className="hidden px-4 pt-6 pb-5 lg:block">
          <span className="block font-semibold">{COMPANY.name}</span>
          <span className="block text-sm text-soft">Entreprise inventée pour la démo</span>
        </Link>
        <div className="pt-6 lg:pt-0">
          <Inbox entries={ENTRIES} activeId={activeId} />
        </div>
      </aside>
      <main className="px-4 py-6 sm:px-8 lg:py-8">
        {activeId && (
          <Link href="/" className="mb-5 inline-block text-sm font-semibold text-petrol lg:hidden">
            ← Tous les messages
          </Link>
        )}
        {children}
      </main>
    </div>
  );
}
