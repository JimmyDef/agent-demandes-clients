import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";

import { handleMessage } from "@/lib/agent";

import { answers, callsTool, MESSAGE, scriptedModel, stops, ticket, TICKET } from "./helpers";

describe("la boucle de l’agent", () => {
  it("exécute l’outil demandé, renvoie le résultat, puis rend la fiche", async () => {
    const model = scriptedModel(callsTool("lookup_customer"), answers(TICKET));
    const run = await handleMessage(MESSAGE, model);

    expect(run).toMatchObject({
      status: "ready",
      customer: { name: "Bruno Marchetti" },
      usage: { turns: 2, inputTokens: 200, outputTokens: 20 },
    });
    expect(model.requests[1].messages.at(-1)).toMatchObject({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "call_lookup_customer", is_error: false }],
    });
  });

  it("ne redemande pas l’adresse d’un client connu, mais la réclame à un inconnu", async () => {
    const known = await handleMessage(
      MESSAGE,
      scriptedModel(callsTool("lookup_customer"), answers(TICKET)),
    );
    const unknown = await handleMessage(
      { ...MESSAGE, from: "inconnu@example.com" },
      scriptedModel(callsTool("lookup_customer"), answers(TICKET)),
    );
    expect(known).toMatchObject({ missing: [] });
    expect(unknown).toMatchObject({ missing: ["address"], customer: null });
  });

  it("cherche le client avec l’adresse d’expédition, même si le modèle en propose une autre", async () => {
    const run = await handleMessage(
      { ...MESSAGE, from: "curieux@example.com" },
      scriptedModel(
        callsTool("lookup_customer", { email: "b.marchetti@example.com" }),
        answers(TICKET),
      ),
    );
    expect(run.customer).toBeNull();
  });

  it("renvoie l’erreur à l’agent quand un outil est mal appelé, sans s’arrêter", async () => {
    const model = scriptedModel(
      callsTool("list_slots", { reason: "hier" }),
      callsTool("supprimer_client"),
      callsTool("constructor"),
      answers(TICKET),
    );
    const run = await handleMessage(MESSAGE, model);
    expect(run.status).toBe("ready");
    expect(run.steps.map((step) => step.isError)).toEqual([true, true, true]);
  });

  it("n’exécute aucun outil quand la réponse a été coupée", async () => {
    const cut = { ...callsTool("lookup_customer"), stop_reason: "max_tokens" as const };
    const run = await handleMessage(MESSAGE, scriptedModel(cut));
    expect(run).toMatchObject({ status: "manual", steps: [] });
  });
});

describe("quand l’agent n’aboutit pas, une personne reprend la main", () => {
  it.each([
    ["un refus", [stops("refusal")]],
    ["une fiche illisible", [answers({ kind: "n’importe quoi" })]],
    ["deux échecs de mise en forme", [stops("schema_enforcement_failed"), stops("schema_enforcement_failed")]],
    ["une boucle sans fin", Array.from({ length: 6 }, () => callsTool("lookup_customer"))],
    ["un service en panne", [new Anthropic.APIConnectionError({ message: "coupure" })]],
  ])("%s", async (_case, script) => {
    const run = await handleMessage(MESSAGE, scriptedModel(...script));
    expect(run.status).toBe("manual");
  });

  it("plafonne ce que l’agent écrit pour toute la demande, pas à chaque tour", async () => {
    const wordy = { ...callsTool("lookup_customer"), usage: { input_tokens: 100, output_tokens: 1_900 } };
    const model = scriptedModel(...Array.from({ length: 6 }, () => wordy as never));
    const run = await handleMessage(MESSAGE, model);
    expect(run).toMatchObject({ status: "manual", reason: "La réponse de l’agent était trop longue." });
    expect(model.requests.map(({ max_tokens }) => max_tokens)).toEqual([4_000, 2_100, 200]);
  });

  it("redemande une fois quand la mise en forme échoue", async () => {
    const run = await handleMessage(
      MESSAGE,
      scriptedModel(stops("schema_enforcement_failed"), answers(TICKET)),
    );
    expect(run.status).toBe("ready");
  });

  it("laisse remonter une erreur de configuration, qui ne se réglera pas toute seule", async () => {
    const broken = new Error("clé absente");
    await expect(handleMessage(MESSAGE, scriptedModel(broken))).rejects.toThrow("clé absente");
  });
});

describe("la fiche passe par les garde-fous", () => {
  it("signale un prix que personne n’a donné", async () => {
    const run = await handleMessage(
      MESSAGE,
      scriptedModel(
        answers(ticket({ reply: { subject: "Devis", body: "Comptez environ 4 500 €." } })),
      ),
    );
    expect(run).toMatchObject({ alerts: [{ code: "invented_amount", blocking: true }] });
  });

  it("lit aussi l’objet du message", async () => {
    const run = await handleMessage(
      { ...MESSAGE, subject: "Entretien le 12 mars" },
      scriptedModel(
        answers(
          ticket({
            facts: { ...TICKET.facts, availability: { value: "Le 12 mars", quote: "le 12 mars" } },
            reply: { subject: "Votre entretien", body: "Nous notons le 12 mars." },
          }),
        ),
      ),
    );
    expect(run).toMatchObject({ alerts: [], ticket: { facts: { availability: { value: "Le 12 mars" } } } });
  });

  it("accepte un créneau rendu par le planning, refuse un créneau inventé", async () => {
    const body = "Nous pouvons passer lundi 11 janvier, de 10 h à 12 h.";
    const script = () => answers(ticket({ reply: { subject: "Passage", body } }));
    const checked = await handleMessage(
      MESSAGE,
      scriptedModel(callsTool("list_slots", { reason: "repair" }), script()),
    );
    const invented = await handleMessage(MESSAGE, scriptedModel(script()));
    expect(checked).toMatchObject({ alerts: [] });
    expect(invented).toMatchObject({
      alerts: [{ code: "invented_date" }, { code: "invented_date" }, { code: "invented_date" }],
    });
  });
});
