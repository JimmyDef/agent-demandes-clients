/**
 * Fait passer les huit messages de la démo dans l'agent et garde ses réponses, telles quelles.
 *
 *   npm run record              avec le vrai modèle (demande un accès à l'API Claude)
 *   npm run record -- --sample  avec les réponses écrites à la main, sans réseau
 */
import { writeFile } from "node:fs/promises";

import type Anthropic from "@anthropic-ai/sdk";

import { SAMPLES } from "@/demo/samples";
import { createSend, DEFAULT_MODEL, handleMessage, type AgentRun, type Send } from "@/lib/agent";
import { EXAMPLES } from "@/lib/messages";
import { costOf } from "@/lib/pricing";
import type { Recordings } from "@/lib/recordings";

const sample = process.argv.includes("--sample");
const model = process.env.AGENT_MODEL ?? DEFAULT_MODEL;

function fromSample(id: string): Send {
  const { calls, ticket } = SAMPLES[id];
  let turn = 0;
  return async () => {
    const call = calls[turn++];
    return {
      model: "exemple écrit à la main",
      stop_reason: call ? "tool_use" : "end_turn",
      content: call
        ? [{ type: "tool_use", id: `call_${turn}`, name: call[0], input: call[1] }]
        : [{ type: "text", text: JSON.stringify(ticket) }],
      usage: { input_tokens: 0, output_tokens: 0 },
    } as unknown as Anthropic.Beta.Messages.BetaMessage;
  };
}

const live = sample ? null : createSend();
const results = await Promise.all(
  EXAMPLES.map(
    async (example): Promise<[string, AgentRun]> => [
      example.id,
      await handleMessage(example, { send: live ?? fromSample(example.id), model }),
    ],
  ),
);

const recordings: Recordings = {
  source: sample ? "sample" : "model",
  recordedAt: new Date().toISOString(),
  runs: Object.fromEntries(results),
};
await writeFile("demo/recordings.json", `${JSON.stringify(recordings, null, 2)}\n`);

for (const [id, run] of results) {
  const cost = costOf(run.model, run.usage);
  const alerts = run.status === "ready" ? run.alerts.map((alert) => alert.message) : [run.reason];
  console.log(
    `${id.padEnd(20)} ${run.status.padEnd(7)} ${cost === null ? "" : `${cost.toFixed(4)} $`}`,
    alerts.length > 0 ? `\n   ${alerts.join("\n   ")}` : "",
  );
}
