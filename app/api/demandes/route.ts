import { createHash, timingSafeEqual } from "node:crypto";

import { createSend, handleMessage, type AgentRun } from "@/lib/agent";
import { toApproval } from "@/lib/approval";
import { EXAMPLES, IncomingMessageSchema, type IncomingMessage } from "@/lib/messages";
import { RECORDINGS } from "@/lib/recordings";

/**
 * La porte d'entrée de l'agent, appelée par n8n.
 *
 * - `AGENT_TOKEN` absent : la route est fermée. C'est le cas de la démo publique.
 * - `AGENT_REPLAY=1` : rejoue les enregistrements, pour essayer le flux sans clé d'API.
 */
export async function POST(request: Request) {
  const token = process.env.AGENT_TOKEN;
  if (!token)
    return Response.json({ error: "Le traitement en direct est fermé ici." }, { status: 503 });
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

  const run = process.env.AGENT_REPLAY
    ? replay(parsed.data)
    : await handleMessage(parsed.data, { send: createSend(), model: process.env.AGENT_MODEL });
  if (!run)
    return Response.json({ error: "Aucun enregistrement pour ce message." }, { status: 404 });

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
