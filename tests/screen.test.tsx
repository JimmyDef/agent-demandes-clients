// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RequestView } from "@/components/RequestView";
import { EXAMPLES } from "@/lib/messages";

import { runSample } from "./helpers";

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  localStorage.clear();
});

async function open(id: string) {
  const example = EXAMPLES.find((entry) => entry.id === id)!;
  const run = await runSample(id, example);
  const { container } = render(
    <RequestView example={example} run={run} received="lundi" cost={null} />,
  );
  return { user: userEvent.setup(), container };
}

const send = () => screen.getByRole<HTMLButtonElement>("button", { name: "Envoyer la réponse" });

describe("l’écran de validation", () => {
  it("bloque l’envoi dès qu’un prix apparaît, et le rouvre quand on revient au texte de l’agent", async () => {
    const { user } = await open("salle-de-bain");
    expect(send().disabled).toBe(false);

    await user.type(screen.getByLabelText("Message"), " Comptez 500 €.");
    expect(send().disabled).toBe(true);
    expect(screen.getByText(/aucun prix ne part sans le commercial/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Revenir au texte de l’agent" }));
    expect(send().disabled).toBe(false);
  });

  it("montre ce qui manque, et ce que la fiche client savait déjà", async () => {
    await open("salle-de-bain");
    expect(screen.getAllByText("à demander")).toHaveLength(2);
    cleanup();
    await open("panne-chaudiere");
    expect(screen.queryByText("à demander")).toBeNull();
    const card = screen.getByRole("complementary", { name: "Fiche préparée par l’agent" });
    expect(within(card).getByText(/8 allée des Trois-Merisiers/)).toBeTruthy();
  });

  it("surligne dans le message le passage d’une information", async () => {
    const { user, container } = await open("salle-de-bain");
    Element.prototype.scrollIntoView = () => {};
    await user.click(screen.getByRole("button", { name: "Nadia Kessler" }));
    expect(container.querySelector('mark[data-active="true"]')?.textContent).toBe("Nadia Kessler");
  });

  it("garde la décision, et permet de l’annuler", async () => {
    const { user } = await open("salle-de-bain");
    await user.click(send());
    expect(screen.getByRole("status").textContent).toBe("Réponse validée.");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(send().disabled).toBe(false);
  });

  it("continue de marcher quand le navigateur refuse le stockage", async () => {
    const refuse = () => {
      throw new DOMException("Accès refusé", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);

    const { user } = await open("salle-de-bain");
    await user.click(send());
    expect(screen.getByRole("status").textContent).toBe("Réponse validée.");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(send().disabled).toBe(false);
  });

  it("ne propose pas de répondre à une publicité", async () => {
    const { user } = await open("publicite");
    expect(screen.queryByRole("button", { name: "Envoyer la réponse" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Classer sans répondre" }));
    expect(screen.getByRole("status").textContent).toBe("Classé sans réponse.");
  });
});
