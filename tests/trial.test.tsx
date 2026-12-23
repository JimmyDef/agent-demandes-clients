// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveTrial } from "@/components/LiveTrial";

import { MESSAGE, runSample } from "./helpers";

const server = vi.fn<typeof fetch>();
const says = (body: unknown, status = 200) => server.mockResolvedValueOnce(Response.json(body, { status }));

beforeEach(() => {
  vi.stubGlobal("fetch", server);
  vi.stubGlobal("scrollTo", () => {});
});

afterEach(() => {
  cleanup();
  server.mockReset();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function write(code = "mon-code") {
  const user = userEvent.setup();
  render(<LiveTrial />);
  await user.type(screen.getByLabelText("Objet"), "Fuite");
  await user.type(screen.getByLabelText("Message"), "Mon évier fuit.");
  await user.type(screen.getByLabelText("Code d’accès"), code);
  await user.click(screen.getByRole("button", { name: "Envoyer à l’agent" }));
  return user;
}

describe("l’essai en direct", () => {
  it("envoie le message avec le code, puis montre la fiche de l’agent", async () => {
    says({ run: await runSample("salle-de-bain", MESSAGE) });
    const user = await write();

    const [url, request] = server.mock.calls[0];
    expect(url).toBe("/api/demandes");
    expect(new Headers(request?.headers).get("authorization")).toBe("Bearer mon-code");
    expect(JSON.parse(String(request?.body))).toMatchObject({ subject: "Fuite", body: "Mon évier fuit." });

    expect(await screen.findByRole("heading", { name: "Réponse proposée" })).toBeTruthy();
    expect(screen.getByText("Mon évier fuit.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Écrire un autre message" }));
    expect(screen.getByLabelText<HTMLInputElement>("Code d’accès").value).toBe("mon-code");
  });

  it.each([
    [401, "Ce code n’est pas le bon."],
    [429, "Trop de messages aujourd’hui."],
    [503, "L’essai en direct est fermé pour le moment."],
  ])("explique un refus %i sans perdre le texte écrit", async (status, message) => {
    says({ error: "Trop de messages aujourd’hui." }, status);
    await write();
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("Mon évier fuit.");
  });

  it.each([
    [429, /dix minutes/],
    [500, /connexion/],
  ])("explique un refus %i qui ne vient pas de l’agent, mais du pare-feu ou du serveur", async (status, message) => {
    server.mockResolvedValueOnce(new Response("Too Many Requests", { status }));
    await write();
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
  });

  it("survit à une coupure du réseau", async () => {
    server.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await write();
    expect((await screen.findByRole("alert")).textContent).toMatch(/connexion/);
  });
});
