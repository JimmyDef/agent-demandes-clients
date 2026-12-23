"use client";

import { useMemo, useRef, useState } from "react";

import type { AgentRun } from "@/lib/agent";
import { evidenceFrom, reviewReply } from "@/lib/checks";
import { setHandled, useHandled, type Outcome } from "@/lib/handled";
import type { Example } from "@/lib/messages";
import { highlight } from "@/lib/segments";
import {
  ASSIGNEE_LABELS,
  FACT_LABELS,
  KIND_LABELS,
  URGENCY_LABELS,
  type FactKey,
  type Ticket,
} from "@/lib/ticket";

type ReadyRun = Extract<AgentRun, { status: "ready" }>;

const SHEET = "rounded-sm bg-sheet shadow-[0_1px_2px_rgba(20,40,42,0.12)]";
const PRIMARY =
  "rounded-sm bg-petrol px-5 py-3 font-semibold text-white hover:bg-petrol-deep disabled:cursor-not-allowed disabled:bg-soft/40";
const SECONDARY = "px-1 py-3 font-semibold text-petrol underline-offset-4 hover:underline";

export function RequestView({
  example,
  run,
  received,
  cost,
}: {
  example: Example;
  run: AgentRun;
  received: string;
  cost: string | null;
}) {
  const [active, setActive] = useState<FactKey | null>(null);
  const messageRef = useRef<HTMLElement>(null);
  const ready = run.status === "ready" ? run : null;

  const marked = (text: string) =>
    ready ? <Marked text={text} facts={ready.ticket.facts} active={active} onHover={setActive} /> : text;

  const showInMessage = (key: FactKey) => {
    setActive(key);
    messageRef.current
      ?.querySelector(`[data-facts~="${key}"]`)
      ?.scrollIntoView({ block: "center" });
  };

  return (
    <article>
      <h1 className="sr-only">
        {example.subject}, message de {example.sender}
      </h1>
      <p className="mb-6 max-w-2xl text-soft">
        <strong className="font-semibold text-ink">À regarder.</strong> {example.watch}
      </p>

      <div className="grid items-start gap-6 wide:grid-cols-[minmax(0,1fr)_25rem]">
        <section ref={messageRef} aria-label="Message reçu" className={`${SHEET} p-5 sm:p-8`}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-line pb-5 text-sm">
            <dt className="text-soft">De</dt>
            <dd className="min-w-0 break-words">
              {example.sender} <span className="text-soft">{example.from}</span>
            </dd>
            <dt className="text-soft">Reçu</dt>
            <dd>{received}</dd>
            <dt className="text-soft">Objet</dt>
            <dd className="font-semibold">{marked(example.subject)}</dd>
          </dl>
          <div className="mt-6 max-w-[62ch] whitespace-pre-line text-lg leading-relaxed">
            {marked(example.body)}
          </div>
        </section>

        <aside aria-label="Fiche préparée par l’agent" className="wide:row-span-2">
          {ready ? (
            <TicketCard
              run={ready}
              active={active}
              onHover={setActive}
              onShow={showInMessage}
              cost={cost}
            />
          ) : (
            <div className={`${SHEET} p-6`}>
              <h2 className="text-xl font-semibold">À traiter à la main</h2>
              <p className="mt-2 text-soft">
                {run.status === "manual" && run.reason} Le message est intact, il attend une personne.
              </p>
            </div>
          )}
        </aside>

        {ready && <ReplyDesk key={example.id} example={example} run={ready} />}
      </div>
    </article>
  );
}

/** Un texte du client, surligné là où la fiche le cite. */
function Marked({
  text,
  facts,
  active,
  onHover,
}: {
  text: string;
  facts: Ticket["facts"];
  active: FactKey | null;
  onHover: (key: FactKey | null) => void;
}) {
  return highlight(text, facts).map((segment, index) =>
    segment.facts.length > 0 ? (
      <mark
        key={index}
        className="mark"
        data-facts={segment.facts.join(" ")}
        data-active={active !== null && segment.facts.includes(active)}
        onMouseEnter={() => onHover(segment.facts[0])}
        onMouseLeave={() => onHover(null)}
      >
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  );
}

/* ---------- La fiche ---------- */

function TicketCard({
  run,
  active,
  onHover,
  onShow,
  cost,
}: {
  run: ReadyRun;
  active: FactKey | null;
  onHover: (key: FactKey | null) => void;
  onShow: (key: FactKey) => void;
  cost: string | null;
}) {
  const { ticket, missing, customer, steps } = run;
  const known: Partial<Record<FactKey, string>> = customer
    ? { name: customer.name, phone: customer.phone, address: customer.address }
    : {};
  const rows = (Object.keys(FACT_LABELS) as FactKey[]).filter(
    (key) => ticket.facts[key] || known[key] || missing.includes(key),
  );

  return (
    <div className={SHEET}>
      <div
        className={`rounded-t-sm px-6 py-5 ${
          ticket.urgency === "now" ? "bg-signal text-white" : "bg-petrol text-white"
        }`}
      >
        <h2 className="text-2xl font-semibold leading-tight">{KIND_LABELS[ticket.kind]}</h2>
        <p className="mt-1">
          {URGENCY_LABELS[ticket.urgency]}. Pour : {ASSIGNEE_LABELS[ticket.assignee].toLowerCase()}.
        </p>
      </div>

      <div className="px-6 py-5">
        <p className="leading-relaxed">{ticket.summary}</p>

        {rows.length > 0 && (
          <dl className="mt-5 border-t border-line">
            {rows.map((key) => {
              const fact = ticket.facts[key];
              return (
                <div key={key} className="grid grid-cols-[6.5rem_1fr] items-baseline gap-3 border-b border-line py-2.5">
                  <dt className="text-sm text-soft">{FACT_LABELS[key]}</dt>
                  <dd className="min-w-0">
                    {fact ? (
                      <button
                        type="button"
                        title="Montrer dans le message"
                        onClick={() => onShow(key)}
                        onMouseEnter={() => onHover(key)}
                        onMouseLeave={() => onHover(null)}
                        className={`-mx-1 block w-fit cursor-pointer rounded-sm px-1 text-left ${
                          active === key ? "bg-mark-on" : "hover:bg-mark"
                        }`}
                      >
                        {fact.value}
                      </button>
                    ) : known[key] ? (
                      <>
                        {known[key]}
                        <span className="block text-sm text-soft">connu par la fiche client</span>
                      </>
                    ) : (
                      <span className="inline-block rounded-sm border border-dashed border-signal px-2 text-signal">
                        à demander
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        {ticket.note && (
          <p className="mt-5 rounded-sm bg-signal-soft px-4 py-3 leading-relaxed">
            <strong className="font-semibold text-signal">À savoir.</strong> {ticket.note}
          </p>
        )}

        <h3 className="mt-6 text-sm font-semibold">Ce que l’agent a consulté</h3>
        {steps.length > 0 ? (
          <ol className="mt-2 space-y-2 text-sm leading-relaxed text-soft">
            {steps.map((step, index) => (
              <li key={index} className="border-l-2 border-line pl-3">
                {step.label}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-soft">Rien : le message suffisait.</p>
        )}
        {cost && <p className="mt-4 text-sm text-soft">{cost}</p>}
      </div>
    </div>
  );
}

/* ---------- La réponse ---------- */

const CONFIRMATIONS: Record<Outcome, string> = {
  sent: "Réponse validée.",
  manual: "Mise de côté, à traiter à la main.",
  ignored: "Classé sans réponse.",
};

function ReplyDesk({ example, run }: { example: Example; run: ReadyRun }) {
  const { ticket } = run;
  const [reply, setReply] = useState(ticket.reply);
  const outcome = useHandled()[example.id];

  // Les mêmes garde-fous que sur le serveur, rejoués à chaque frappe.
  const alerts = useMemo(
    () => reviewReply(reply, ticket.kind, evidenceFrom(example, run.toolResults)),
    [reply, ticket.kind, example, run.toolResults],
  );
  const removed = run.alerts.filter((alert) => alert.code === "quote_not_found");
  const blocked = alerts.some((alert) => alert.blocking);
  const edited =
    reply && ticket.reply && (reply.body !== ticket.reply.body || reply.subject !== ticket.reply.subject);

  if (outcome) {
    return (
      <section aria-label="Suite donnée" className={`${SHEET} p-5 sm:p-8`}>
        <p role="status" className="text-lg font-semibold">
          {CONFIRMATIONS[outcome]}
        </p>
        <p className="mt-1 text-soft">
          {outcome === "sent" &&
            `En vrai, elle partirait maintenant et la fiche irait à : ${ASSIGNEE_LABELS[ticket.assignee].toLowerCase()}. `}
          Dans la démo, rien ne sort de votre navigateur.
        </p>
        <button type="button" onClick={() => setHandled(example.id, null)} className={SECONDARY}>
          Annuler
        </button>
      </section>
    );
  }

  if (!reply) {
    return (
      <section aria-label="Réponse proposée" className={`${SHEET} p-5 sm:p-8`}>
        <h2 className="text-xl font-semibold">Aucune réponse à envoyer</h2>
        <button
          type="button"
          onClick={() => setHandled(example.id, "ignored")}
          className={`${PRIMARY} mt-5`}
        >
          Classer sans répondre
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Réponse proposée" className={`${SHEET} p-5 sm:p-8`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-xl font-semibold">Réponse proposée</h2>
        {edited && (
          <button
            type="button"
            onClick={() => setReply(ticket.reply)}
            className="text-sm font-semibold text-petrol underline-offset-4 hover:underline"
          >
            Revenir au texte de l’agent
          </button>
        )}
      </div>

      <label className="mt-5 block text-sm text-soft" htmlFor="reply-subject">
        Objet
      </label>
      <input
        id="reply-subject"
        value={reply.subject}
        onChange={(event) => setReply({ ...reply, subject: event.target.value })}
        className="mt-1 w-full rounded-sm border border-line px-3 py-2 text-base font-semibold"
      />
      <label className="mt-4 block text-sm text-soft" htmlFor="reply-body">
        Message
      </label>
      <textarea
        id="reply-body"
        value={reply.body}
        onChange={(event) => setReply({ ...reply, body: event.target.value })}
        aria-describedby="reply-alerts"
        rows={Math.min(18, reply.body.split("\n").length + 5)}
        className="mt-1 w-full resize-y rounded-sm border border-line px-3 py-2 text-base leading-relaxed"
      />

      <div id="reply-alerts" aria-live="polite">
        {[...removed, ...alerts].map((alert) => (
          <p
            key={alert.code + alert.message}
            className={`mt-3 border-l-4 py-1 pl-3 ${
              alert.blocking ? "border-signal text-signal" : "border-line text-soft"
            }`}
          >
            {alert.message}
          </p>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
        <button
          type="button"
          disabled={blocked}
          onClick={() => setHandled(example.id, "sent")}
          className={PRIMARY}
        >
          Envoyer la réponse
        </button>
        <button type="button" onClick={() => setHandled(example.id, "manual")} className={SECONDARY}>
          Traiter à la main
        </button>
      </div>
    </section>
  );
}
