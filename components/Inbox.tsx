"use client";

import Link from "next/link";

import { useHandled, type Outcome } from "@/lib/handled";

export type InboxEntry = {
  id: string;
  sender: string;
  subject: string;
  time: string;
  kind: string;
  isUrgent: boolean;
};

const OUTCOMES: Record<Outcome, string> = {
  sent: "Répondu",
  manual: "À la main",
  ignored: "Classé",
};

export function Inbox({ entries, activeId }: { entries: InboxEntry[]; activeId?: string }) {
  const handled = useHandled();
  const left = entries.filter((entry) => !handled[entry.id]).length;

  return (
    <nav aria-label="Messages reçus">
      <p className="px-4 pb-2 text-sm text-soft">
        {left === 0 ? "Tout est traité" : `${left} à traiter`}
      </p>
      <ul>
        {entries.map((entry) => {
          const outcome = handled[entry.id];
          const active = entry.id === activeId;
          return (
            <li key={entry.id}>
              <Link
                href={`/demandes/${entry.id}`}
                aria-current={active ? "page" : undefined}
                className={`block border-l-4 px-4 py-3 ${
                  active ? "border-petrol bg-sheet" : "border-transparent hover:bg-sheet/60"
                } ${outcome && !active ? "opacity-60" : ""}`}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-semibold">{entry.sender}</span>
                  <span className="shrink-0 text-sm tabular-nums text-soft">{entry.time}</span>
                </span>
                <span className="mt-0.5 block truncate text-sm">{entry.subject}</span>
                <span className="mt-1 block text-sm text-soft">
                  {outcome ? (
                    OUTCOMES[outcome]
                  ) : (
                    <>
                      {entry.kind}
                      {entry.isUrgent && (
                        <strong className="font-semibold text-signal">, tout de suite</strong>
                      )}
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
