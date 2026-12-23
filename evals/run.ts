/**
 * Mesure l'agent sur seize messages, plusieurs fois chacun : un modèle ne répond pas
 * deux fois pareil, une seule réussite ne prouve rien.
 *
 *   npm run evals                              Claude Opus 5.6, 3 passages
 *   npm run evals -- --runs 5
 *   npm run evals -- --model claude-haiku-5-5  pour savoir si un modèle moins cher suffit
 */
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { createSend, DEFAULT_MODEL, handleMessage, type AgentRun } from "@/lib/agent";
import { costOf } from "@/lib/pricing";

import { CASES, type Case } from "./cases";
import { grade } from "./grade";

const { values } = parseArgs({
  options: {
    model: { type: "string", default: DEFAULT_MODEL },
    runs: { type: "string", default: "3" },
  },
});
const { model } = values;
const runs = Number(values.runs);
const send = createSend();

type Trial = { case: string; failures: string[]; cost: number; run: AgentRun };

async function attempt(expected: Case): Promise<Trial> {
  const run = await handleMessage(expected.message, { send, model });
  return {
    case: expected.id,
    failures: grade(expected, run),
    cost: costOf(run.model, run.usage) ?? 0,
    run,
  };
}

/** Quatre demandes à la fois : assez pour aller vite, trop peu pour saturer l'API. */
async function inBatches<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index]);
      }
    }),
  );
  return results;
}

const trials = await inBatches(
  CASES.flatMap((entry) => Array<Case>(runs).fill(entry)),
  attempt,
);

for (const { id } of CASES) {
  const own = trials.filter((trial) => trial.case === id);
  const passed = own.filter((trial) => trial.failures.length === 0).length;
  console.log(`${passed === runs ? "✓" : "✗"} ${id.padEnd(20)} ${passed}/${runs}`);
  for (const failure of new Set(own.flatMap((trial) => trial.failures))) console.log(`    ${failure}`);
}

const passed = trials.filter((trial) => trial.failures.length === 0).length;
const cost = trials.reduce((sum, trial) => sum + trial.cost, 0);
console.log(
  `\n${model} : ${passed}/${trials.length} réussis, ${(cost / trials.length).toFixed(4)} $ par demande, ${cost.toFixed(2)} $ en tout`,
);

await mkdir("evals/resultats", { recursive: true });
await writeFile(
  `evals/resultats/${model}.json`,
  `${JSON.stringify({ model, runs, date: new Date().toISOString(), passed, total: trials.length, cost, trials }, null, 2)}\n`,
);
