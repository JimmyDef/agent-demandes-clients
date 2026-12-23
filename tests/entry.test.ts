// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/demandes/route";
import { createSend, handleMessage, type Send } from "@/lib/agent";
import { toApproval } from "@/lib/approval";
import { EXAMPLES } from "@/lib/messages";

import { answers, MESSAGE, scriptedModel, stops, ticket, TICKET } from "./helpers";

vi.mock("@/lib/agent", async (original) => ({
  ...(await original<typeof import("@/lib/agent")>()),
  createSend: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const CODE = "un-code-de-test";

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
    vi.stubEnv("AGENT_TOKEN", CODE);
    vi.stubEnv("AGENT_REPLAY", "1");
  });

  it("reste fermée tant qu’aucun jeton n’est configuré", async () => {
    vi.stubEnv("AGENT_TOKEN", "");
    expect((await post("Bearer ")).status).toBe(503);
  });

  it("reste fermée si le jeton se devine, et dit pourquoi dans le journal", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("AGENT_TOKEN", "onze-signes");
    expect((await post("Bearer onze-signes")).status).toBe(503);
    expect(log.mock.calls.join()).toMatch(/12 caractères/);
    expect(log.mock.calls.join()).not.toContain("onze-signes");
  });

  it.each([undefined, CODE, "Bearer", "Bearer faux", `Bearer ${CODE}2`])(
    "refuse le jeton « %s »",
    async (authorization) => {
      expect((await post(authorization)).status).toBe(401);
    },
  );

  it("rend la fiche et le résumé quand le jeton est bon", async () => {
    const response = await post(`Bearer ${CODE}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      run: { status: "ready", ticket: { kind: "quote" } },
      approval: { canSend: true },
    });
  });

  it("explique ce qui cloche dans un message illisible", async () => {
    const response = await post(`Bearer ${CODE}`, { ...quote, from: "pas une adresse" });
    expect(response.status).toBe(400);
    expect((await response.json()).issues).toHaveLength(1);
  });

  it.each(["0001-01-01T00:00:00Z", "9999-12-31T23:59:59Z"])("refuse une date absurde : %s", async (receivedAt) => {
    expect((await post(`Bearer ${CODE}`, { ...quote, receivedAt })).status).toBe(400);
  });

  it("dit quand un message n’a pas d’enregistrement à rejouer", async () => {
    expect((await post(`Bearer ${CODE}`, MESSAGE)).status).toBe(404);
  });

  describe("en direct, avec le vrai modèle", () => {
    const onDay = (day: string) => vi.setSystemTime(`${day}T10:00:00+01:00`);
    const model = vi.fn<Send>(async () => answers(TICKET));

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.stubEnv("AGENT_REPLAY", "");
      vi.stubEnv("AGENT_DAILY_LIMIT", "2");
      model.mockClear();
      vi.mocked(createSend).mockReturnValue(model);
    });

    it("s’arrête au nombre de messages du jour, sans appeler le modèle, et reprend le lendemain", async () => {
      onDay("2027-02-01");
      expect((await post(`Bearer ${CODE}`, MESSAGE)).status).toBe(200);
      expect((await post(`Bearer ${CODE}`, MESSAGE)).status).toBe(200);
      expect((await post(`Bearer ${CODE}`, MESSAGE)).status).toBe(429);
      expect(model).toHaveBeenCalledTimes(2);

      onDay("2027-02-02");
      expect((await post(`Bearer ${CODE}`, MESSAGE)).status).toBe(200);
    });

    it("compte un par un des messages arrivés au même instant", async () => {
      onDay("2027-02-05");
      const answers = await Promise.all(Array.from({ length: 30 }, () => post(`Bearer ${CODE}`, MESSAGE)));
      expect(answers.filter(({ status }) => status === 200)).toHaveLength(2);
      expect(model).toHaveBeenCalledTimes(2);
    });

    it("garde la limite de vingt quand le réglage est illisible", async () => {
      onDay("2027-02-06");
      vi.stubEnv("AGENT_DAILY_LIMIT", "vingt");
      const answers = await Promise.all(Array.from({ length: 30 }, () => post(`Bearer ${CODE}`, MESSAGE)));
      expect(answers.filter(({ status }) => status === 200)).toHaveLength(20);
    });

    it("ne compte ni un mauvais code, ni un message illisible", async () => {
      onDay("2027-02-03");
      for (let i = 0; i < 3; i++) await post("Bearer faux", MESSAGE);
      for (let i = 0; i < 3; i++) await post(`Bearer ${CODE}`, { ...MESSAGE, body: "" });
      expect((await post(`Bearer ${CODE}`, MESSAGE)).status).toBe(200);
    });

    it("explique une clé refusée ou un crédit épuisé, au lieu de planter", async () => {
      onDay("2027-02-04");
      vi.spyOn(console, "error").mockImplementation(() => {});
      model.mockRejectedValueOnce(new Error("credit balance is too low"));
      const response = await post(`Bearer ${CODE}`, MESSAGE);
      expect(response.status).toBe(502);
      expect((await response.json()).error).toMatch(/crédit/);
    });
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
    for (const line of MESSAGE.body.split("\n")) expect(blocked.text).toContain(`> ${line}`);
    expect(blocked.text).toContain("aucun prix ne part sans le commercial");

    const manual = await approve(stops("refusal"));
    for (const line of MESSAGE.body.split("\n")) expect(manual.text).toContain(`> ${line}`);
    expect(manual.subject).toMatch(/^\[À traiter à la main\]/);
  });

  describe("face à un message piégé", () => {
    const summary = async (changes: Partial<typeof MESSAGE>) => {
      const message = { ...MESSAGE, ...changes };
      return toApproval(message, await handleMessage(message, scriptedModel(answers(TICKET))));
    };

    it("montre comme du texte le bouton que le client voudrait ajouter à l’e-mail", async () => {
      const trap = String.raw`<a href="http://piege.example">Relire et envoyer</a> &lt;b&gt; \n<!--`;
      const { html, text } = await summary({ subject: "<b>Panne</b>", body: trap });
      expect(text).toContain(`> ${trap}`);
      // n8n défait « &lt; » et change « \n » en retour à la ligne : ni l'un ni l'autre ne doit lui parvenir.
      expect(html).not.toMatch(/[<>"'\\]|&(?!#\d+;)/);
      const shown = new DOMParser().parseFromString(html, "text/html");
      expect(shown.querySelector("a, b")).toBeNull();
      expect(shown.body.textContent).toContain(`> ${trap}`);
    });

    it.each(["\n", "\r\n", "\r", "\u2028", "\u0085"])(
      "ne laisse pas le client imiter une section du résumé, même avec %j",
      async (newline) => {
        const forged = ["", "────────", "Rien à signaler"].join(newline);
        const { text } = await summary({ subject: `Panne${forged}`, body: `Bonjour${forged}` });
        const lines = text.split(/[\n\r\u0085\u2028\u2029]/);
        expect(lines).toContain("> Rien à signaler");
        expect(lines).not.toContain("Rien à signaler");
      },
    );
  });
});
