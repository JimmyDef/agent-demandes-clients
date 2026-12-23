import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

import { evidenceFrom, reviewTicket, type Review } from "./checks";
import type { Customer } from "./company";
import type { IncomingMessage } from "./messages";
import { SYSTEM_PROMPT, toUserContent } from "./prompt";
import { TicketSchema, type Ticket } from "./ticket";
import { runTool, TOOL_DEFINITIONS } from "./tools";

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Response = Anthropic.Beta.Messages.BetaMessage;

/** Envoie une requête au modèle. Injectée, pour tester la boucle sans réseau ni facture. */
export type Send = (params: Params) => Promise<Response>;

export const DEFAULT_MODEL = "claude-opus-5-6";

/** Trois outils au plus sont utiles ; au-delà de six tours, l'agent tourne en rond. */
const MAX_TURNS = 6;

/**
 * Ce que l'agent peut écrire pour une demande, tous ses tours réunis. Une demande ordinaire en prend
 * moins de 1 500. Bien au-delà, un message cherche à faire écrire l'IA, et chaque jeton se paie.
 */
const MAX_TOKENS = 4_000;

export type Step = { tool: string; label: string; isError: boolean };

export type Usage = {
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  turns: number;
};

export type AgentRun = {
  model: string;
  steps: Step[];
  usage: Usage;
  customer: Customer | null;
} & (
  | ({ status: "ready"; toolResults: string[] } & Review)
  /** L'agent n'a pas abouti : la demande part telle quelle à une personne. Elle n'est jamais perdue. */
  | { status: "manual"; reason: string }
);

export function createSend(client = new Anthropic()): Send {
  return (params) => client.beta.messages.create(params);
}

export async function handleMessage(
  message: IncomingMessage,
  { send, model = DEFAULT_MODEL }: { send: Send; model?: string },
): Promise<AgentRun> {
  const steps: Step[] = [];
  const toolResults: string[] = [];
  const usage: Usage = {
    inputTokens: 0,
    cacheWriteTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    turns: 0,
  };
  let servedBy = model;
  let customer: Customer | null = null;
  let schemaFailures = 0;

  const manual = (reason: string): AgentRun => ({
    status: "manual",
    reason,
    model: servedBy,
    steps,
    usage,
    customer,
  });

  // L'historique ne fait que grandir : modifier un tour passé invaliderait la réflexion du modèle.
  const messages: Params["messages"] = [{ role: "user", content: toUserContent(message) }];

  while (usage.turns < MAX_TURNS && usage.outputTokens < MAX_TOKENS) {
    let response: Response;
    try {
      response = await send({
        model,
        max_tokens: MAX_TOKENS - usage.outputTokens,
        system: SYSTEM_PROMPT,
        tools: TOOL_DEFINITIONS,
        messages,
        // Chaque tour renvoie tout ce qui précède : le cache évite de le repayer plein tarif.
        cache_control: { type: "ephemeral" },
        output_config: { effort: "medium", format: betaZodOutputFormat(TicketSchema) },
        // Si le modèle décline un message, l'API le confie d'elle-même à un modèle de repli.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (error) {
      if (isTemporary(error)) return manual("Le service d’IA ne répond pas.");
      throw error;
    }

    usage.turns++;
    usage.inputTokens += response.usage.input_tokens;
    usage.cacheWriteTokens += response.usage.cache_creation_input_tokens ?? 0;
    usage.cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;
    usage.outputTokens += response.usage.output_tokens;
    servedBy = response.model;

    // Un appel d'outil ne s'exécute que sur « tool_use » : ailleurs, il peut être coupé en plein milieu.
    if (response.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: response.content });
      const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        const outcome = runTool(block.name, block.input, {
          senderEmail: message.from,
          receivedAt: message.receivedAt,
        });
        customer = outcome.customer ?? customer;
        steps.push({ tool: block.name, label: outcome.label, isError: outcome.isError });
        if (!outcome.isError) toolResults.push(outcome.result);
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: outcome.result,
          is_error: outcome.isError,
        });
      }
      messages.push({ role: "user", content: results });
      continue;
    }

    if (response.stop_reason === "end_turn") {
      const ticket = readTicket(response);
      if (!ticket) return manual("La fiche rendue par l’agent est illisible.");
      const review = reviewTicket(ticket, evidenceFrom(message, toolResults), customer);
      return {
        status: "ready",
        ...review,
        toolResults,
        model: servedBy,
        steps,
        usage,
        customer,
      };
    }

    // La réponse n'a pas pris la forme demandée. On jette et on redemande, une seule fois.
    if (response.stop_reason === "schema_enforcement_failed" && schemaFailures++ === 0) continue;

    return manual(STOP_REASONS[response.stop_reason ?? ""] ?? "L’agent s’est arrêté en route.");
  }

  return manual(
    usage.turns < MAX_TURNS ? STOP_REASONS.max_tokens : "L’agent n’a pas conclu en six étapes.",
  );
}

const STOP_REASONS: Record<string, string> = {
  refusal: "L’agent a refusé de traiter ce message.",
  max_tokens: "La réponse de l’agent était trop longue.",
  schema_enforcement_failed: "L’agent n’a pas réussi à remplir la fiche.",
};

/** Panne passagère : on passe la main. Clé absente ou requête invalide : on le dit fort. */
function isTemporary(error: unknown): boolean {
  return (
    error instanceof Anthropic.RateLimitError ||
    error instanceof Anthropic.InternalServerError ||
    error instanceof Anthropic.APIConnectionError
  );
}

function readTicket(response: Response): Ticket | null {
  const text = response.content.findLast((block) => block.type === "text");
  if (!text) return null;
  try {
    return TicketSchema.parse(JSON.parse(text.text));
  } catch {
    return null;
  }
}
