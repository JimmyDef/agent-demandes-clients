import type Anthropic from "@anthropic-ai/sdk";

import { SAMPLES } from "@/demo/samples";
import { handleMessage, type Send } from "@/lib/agent";
import type { IncomingMessage } from "@/lib/messages";
import type { Ticket } from "@/lib/ticket";

type Response = Anthropic.Beta.Messages.BetaMessage;

export const MESSAGE: IncomingMessage = {
  from: "b.marchetti@example.com",
  subject: "Panne",
  receivedAt: "2027-01-11T07:12:00+01:00",
  body: "Bonjour, la chaudière affiche E133.\nJe suis au 06 39 98 41 27.\nBruno Marchetti",
};

export const TICKET: Ticket = {
  kind: "repair",
  urgency: "now",
  summary: "Chaudière à l’arrêt, code E133.",
  facts: {
    name: { value: "Bruno Marchetti", quote: "Bruno Marchetti" },
    phone: { value: "06 39 98 41 27", quote: "06 39 98 41 27" },
    address: null,
    need: { value: "Réparer la chaudière", quote: "la chaudière affiche E133" },
    equipment: null,
    availability: null,
  },
  assignee: "on_call",
  reply: { subject: "Votre panne", body: "Bonjour, nous nous en occupons." },
  note: null,
};

export const ticket = (changes: Partial<Ticket>): Ticket => ({ ...TICKET, ...changes });

const reply = (stop_reason: string, content: unknown[]) =>
  ({
    model: "claude-opus-5-6",
    stop_reason,
    content,
    usage: { input_tokens: 100, output_tokens: 10 },
  }) as unknown as Response;

export const callsTool = (name: string, input: unknown = {}, id = `call_${name}`) =>
  reply("tool_use", [{ type: "tool_use", id, name, input }]);

export const answers = (value: unknown) =>
  reply("end_turn", [{ type: "text", text: JSON.stringify(value) }]);

export const stops = (reason: string) => reply(reason, []);

/** Un modèle simulé : il rejoue les réponses données, et garde une copie de ce qu'on lui envoie. */
export function scriptedModel(...script: (Response | Error)[]) {
  const requests: Pick<Parameters<Send>[0], "messages" | "max_tokens">[] = [];
  const send: Send = async (params) => {
    requests.push({ messages: structuredClone(params.messages), max_tokens: params.max_tokens });
    const next = script.shift();
    if (!next) throw new Error("Le modèle simulé n’a plus de réponse prévue");
    if (next instanceof Error) throw next;
    return next;
  };
  return { send, requests };
}

/** Fait passer dans l'agent la réponse écrite à la main pour ce message. Elle ne change jamais, contrairement aux enregistrements. */
export function runSample(id: string, message: IncomingMessage) {
  const { calls, ticket: sample } = SAMPLES[id];
  return handleMessage(
    message,
    scriptedModel(...calls.map(([name, input]) => callsTool(name, input)), answers(sample)),
  );
}
