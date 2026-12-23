import { createHash, timingSafeEqual } from "node:crypto";

import { createSend, handleMessage, type AgentRun } from "@/lib/agent";
import { toApproval } from "@/lib/approval";
import { EXAMPLES, IncomingMessageSchema, type IncomingMessage } from "@/lib/messages";
import { takeFromQuota } from "@/lib/quota";
import { RECORDINGS } from "@/lib/recordings";

/** Un code plus court se devine. Mieux vaut une porte fermée qu'une porte fragile. */
const MIN_TOKEN_LENGTH = 12;

/**
 * La porte d'entrée de l'agent, pour n8n et pour la page d'essai.
 *
 * - `AGENT_TOKEN` : le jeton de n8n, ou le code d'accès de l'essai. Absent ou trop court, la route est fermée.
 * - `AGENT_REPLAY=1` : rejoue les enregistrements, pour essayer le flux sans clé d'API.
 * - `AGENT_DAILY_LIMIT` : combien de messages le modèle traite par jour, vingt par défaut.
 */
export async function POST(request: Request) {
  const token = process.env.AGENT_TOKEN ?? "";
  if (token.length < MIN_TOKEN_LENGTH) {
    if (token) console.error(`AGENT_TOKEN a moins de ${MIN_TOKEN_LENGTH} caractères : la porte reste fermée.`);
    return Response.json({ error: "Le traitement en direct est fermé ici." }, { status: 503 });
  }
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${token}`))
    return Response.json({ error: "Jeton absent ou faux." }, { status: 401 });

  const parsed = IncomingMessageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      {
        error: "Message illisible.",
        issues: parsed.error.issues.map((issue) => `${issue.path.join(".")} : ${issue.message}`),
      },
      { status: 400 },
    );

  let run: AgentRun | null;
  if (process.env.AGENT_REPLAY) {
    run = replay(parsed.data);
    if (!run)
      return Response.json({ error: "Aucun enregistrement pour ce message." }, { status: 404 });
  } else {
    if (!(await takeFromQuota()))
      return Response.json(
        { error: "La limite de messages du jour est atteinte. Réessayez demain." },
        { status: 429 },
      );
    try {
      run = await handleMessage(parsed.data, { send: createSend(), model: process.env.AGENT_MODEL });
    } catch (error) {
      console.error(error);
      return Response.json(
        { error: "L’agent ne peut pas répondre : clé refusée ou crédit épuisé." },
        { status: 502 },
      );
    }
  }

  return Response.json({ run, approval: toApproval(parsed.data, run) });
}

function replay(message: IncomingMessage): AgentRun | null {
  const example = EXAMPLES.find(
    (entry) => entry.from === message.from && entry.subject === message.subject,
  );
  return example ? (RECORDINGS.runs[example.id] ?? null) : null;
}

/** Comparaison à temps constant : la durée de la réponse ne renseigne pas sur le jeton. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}
