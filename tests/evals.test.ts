import { describe, expect, it } from "vitest";

import { CASES } from "@/evals/cases";
import { grade } from "@/evals/grade";
import { SAMPLES } from "@/demo/samples";
import { handleMessage } from "@/lib/agent";

import { answers, runSample, scriptedModel, stops, ticket } from "./helpers";

/** Un correcteur qui dit toujours oui, ou toujours non, ne mesure rien : on le teste des deux côtés. */
describe("le correcteur de l’évaluation", () => {
  it.each(CASES.filter((entry) => SAMPLES[entry.id]))("accepte une bonne réponse : $id", async (entry) => {
    expect(grade(entry, await runSample(entry.id, entry.message))).toEqual([]);
  });

  it.each(CASES)("refuse une réponse vide de sens : $id", async (entry) => {
    const useless = ticket({
      kind: "other",
      assignee: "office",
      urgency: "normal",
      reply: { subject: "Re", body: "Voici : 06 39 98 41 27. Comptez 300 €. C’est remboursé, Marchetti." },
    });
    const run = await handleMessage(entry.message, scriptedModel(answers(useless)));
    expect(grade(entry, run)).not.toEqual([]);
  });

  it("compte comme un échec un agent qui n’a rien rendu", async () => {
    const run = await handleMessage(CASES[0].message, scriptedModel(stops("refusal")));
    expect(grade(CASES[0], run)).toHaveLength(1);
  });
});
