"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import type { AgentRun } from "@/lib/agent";
import { formatReceived } from "@/lib/format";
import { setHandled } from "@/lib/handled";
import type { IncomingMessage } from "@/lib/messages";
import { describeCost } from "@/lib/pricing";

import { RequestView } from "./RequestView";
import { FIELD, PRIMARY, SECONDARY, SHEET } from "./styles";

const ID = "essai";
const LABEL = "block text-sm text-soft";
const LINK = "font-semibold text-petrol underline underline-offset-4";

type Draft = { from: string; subject: string; body: string; code: string };
type State =
  | { step: "writing"; error?: string }
  | { step: "waiting" }
  | { step: "done"; message: IncomingMessage; run: AgentRun };

const REFUSALS: Record<number, string> = {
  401: "Ce code n’est pas le bon.",
  503: "L’essai en direct est fermé pour le moment.",
};

const CUT = "La connexion a été coupée. Réessayez.";
const TOO_FAST = "Trop de messages en peu de temps. Réessayez dans dix minutes.";

async function askAgent(message: IncomingMessage, code: string): Promise<State> {
  try {
    const response = await fetch("/api/demandes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${code}` },
      body: JSON.stringify(message),
    });
    // Notre route explique ses refus en JSON. Le pare-feu de Vercel, non.
    const answer = await response.json().catch(() => null);
    if (response.ok && answer) return { step: "done", message, run: answer.run };
    const unexplained = response.status === 429 ? TOO_FAST : CUT;
    return { step: "writing", error: REFUSALS[response.status] ?? answer?.error ?? unexplained };
  } catch {
    return { step: "writing", error: CUT };
  }
}

/** On écrit à l'entreprise comme un client, et le vrai agent répond sous les yeux du visiteur. */
export function LiveTrial() {
  const [draft, setDraft] = useState<Draft>({ from: "client@example.com", subject: "", body: "", code: "" });
  const [state, setState] = useState<State>({ step: "writing" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { code, ...written } = Object.fromEntries(new FormData(event.currentTarget)) as Draft;
    setDraft({ code, ...written });
    setState({ step: "waiting" });
    setHandled(ID, null);
    setState(await askAgent({ ...written, receivedAt: new Date().toISOString() }, code));
    window.scrollTo(0, 0);
  }

  if (state.step === "done") {
    const { message, run } = state;
    return (
      <>
        <RequestView
          key={message.receivedAt}
          example={{
            ...message,
            id: ID,
            sender: "Vous",
            watch: "Le vrai agent vient de lire votre message. Rien n’était préparé.",
          }}
          run={run}
          received={formatReceived(message.receivedAt)}
          cost={describeCost(run)}
        />
        <button type="button" onClick={() => setState({ step: "writing" })} className={`${SECONDARY} mt-4`}>
          Écrire un autre message
        </button>
      </>
    );
  }

  const waiting = state.step === "waiting";
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-semibold leading-tight text-balance sm:text-4xl">
        Écrivez à l’entreprise, l’agent prépare la réponse
      </h1>
      <p className="mt-4 text-lg leading-relaxed">
        Mettez-vous à la place d’un client : une panne, un devis, une question piège. Le vrai agent
        lit votre message et prépare la réponse en une dizaine de secondes. Rien n’est envoyé.
      </p>

      <form onSubmit={submit} className={`${SHEET} mt-8 p-5 sm:p-8`}>
        <fieldset disabled={waiting} className="space-y-5">
          <Field
            id="from"
            label="Votre adresse e-mail"
            hint="Une adresse inventée suffit. Avec b.marchetti@example.com, l’agent reconnaît un client."
          >
            <input id="from" name="from" type="email" required autoComplete="username" defaultValue={draft.from} aria-describedby="from-hint" className={FIELD} />
          </Field>
          <Field id="subject" label="Objet">
            <input id="subject" name="subject" maxLength={300} autoComplete="off" defaultValue={draft.subject} className={`${FIELD} font-semibold`} />
          </Field>
          <Field
            id="body"
            label="Message"
            hint="N’écrivez rien de personnel : le texte part à l’API de Claude, qui le garde 30 jours."
          >
            <textarea id="body" name="body" required rows={7} maxLength={2000} defaultValue={draft.body} aria-describedby="body-hint" className={`${FIELD} resize-y leading-relaxed`} />
          </Field>
          <Field
            id="code"
            label="Code d’accès"
            hint={
              <>
                Chaque essai a un coût. Demandez un code à{" "}
                <a href="https://github.com/JimmyDef" className={LINK}>
                  Jimmy Defains
                </a>
                .
              </>
            }
          >
            <input id="code" name="code" type="password" required autoComplete="current-password" defaultValue={draft.code} aria-describedby="code-hint" className={FIELD} />
          </Field>
          <button type="submit" className={PRIMARY}>
            Envoyer à l’agent
          </button>
        </fieldset>
        <p role="status" className="mt-4 text-soft empty:hidden">
          {waiting && "L’agent lit le message, consulte ses outils et rédige…"}
        </p>
        {state.step === "writing" && state.error && (
          <p role="alert" className="mt-4 border-l-4 border-signal py-1 pl-3 text-signal">
            {state.error}
          </p>
        )}
      </form>
    </div>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}
