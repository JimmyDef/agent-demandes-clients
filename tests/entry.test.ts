import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/demandes/route";
import { handleMessage } from "@/lib/agent";
import { toApproval } from "@/lib/approval";
import { EXAMPLES } from "@/lib/messages";

import { answers, MESSAGE, scriptedModel, stops, ticket, TICKET } from "./helpers";

afterEach(() => vi.unstubAllEnvs());

describe("la porte d’entrée", () => {
  const quote = EXAMPLES.find(({ id }) => id === "salle-de-bain")!;
  const post = (authorization?: string, body: unknown = quote) =>
    POST(
      new Request("http://localhost/api/demandes", {
        method: "POST",
        headers: authorization ? { authorization } : {},
        body: JSON.stringify(body),
      }),
    );

  beforeEach(() => {
    vi.stubEnv("AGENT_TOKEN", "secret");
    vi.stubEnv("AGENT_REPLAY", "1");
  });

  it("reste fermée tant qu’aucun jeton n’est configuré", async () => {
    vi.stubEnv("AGENT_TOKEN", "");
    expect((await post("Bearer ")).status).toBe(503);
  });

  it.each([undefined, "secret", "Bearer", "Bearer faux", "Bearer secret2"])(
    "refuse le jeton « %s »",
    async (authorization) => {
      expect((await post(authorization)).status).toBe(401);
    },
  );

  it("rend la fiche et le résumé quand le jeton est bon", async () => {
    const response = await post("Bearer secret");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      run: { status: "ready", ticket: { kind: "quote" } },
      approval: { canSend: true },
    });
  });

  it("explique ce qui cloche dans un message illisible", async () => {
    const response = await post("Bearer secret", { ...quote, from: "pas une adresse" });
    expect(response.status).toBe(400);
    expect((await response.json()).issues).toHaveLength(1);
  });

  it("dit quand un message n’a pas d’enregistrement à rejouer", async () => {
    expect((await post("Bearer secret", MESSAGE)).status).toBe(404);
  });
});

describe("le résumé pour la personne qui valide", () => {
  const approve = async (...script: Parameters<typeof scriptedModel>) =>
    toApproval(MESSAGE, await handleMessage(MESSAGE, scriptedModel(...script)));
  const reply = (body: string) => answers(ticket({ reply: { subject: "Votre panne", body } }));

  it("propose d’envoyer une réponse sans alerte", async () => {
    expect((await approve(answers(TICKET))).canSend).toBe(true);
  });

  it.each([
    ["un prix inventé", reply("Comptez 300 €.")],
    ["un rendez-vous inventé", reply("Nous passerons mardi.")],
    ["un message indésirable", answers(ticket({ kind: "unwanted", reply: null }))],
    ["un agent qui n’a pas abouti", stops("refusal")],
  ])("n’offre pas l’envoi pour %s", async (_case, answer) => {
    expect((await approve(answer)).canSend).toBe(false);
  });

  it("joint toujours le message d’origine, et dit pourquoi l’envoi est bloqué", async () => {
    const blocked = await approve(reply("Comptez 300 €."));
    expect(blocked.text).toContain(MESSAGE.body);
    expect(blocked.text).toContain("aucun prix ne part sans le commercial");

    const manual = await approve(stops("refusal"));
    expect(manual.text).toContain(MESSAGE.body);
    expect(manual.subject).toMatch(/^\[À traiter à la main\]/);
  });
});
