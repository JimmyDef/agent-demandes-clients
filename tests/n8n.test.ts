import { describe, expect, it } from "vitest";

import workflow from "@/n8n/demandes-clients.json";

/** `npm run n8n:verifier` essaie le vrai flux. Ici, de quoi remarquer un réglage perdu en le réexportant de n8n. */
describe("le flux n8n", () => {
  const settings = (name: string) => workflow.nodes.find((node) => node.name === name)?.parameters;

  it("met le résumé protégé dans l’e-mail de relecture, jamais le texte brut", () => {
    expect(settings("Relire et corriger")).toMatchObject({ message: "={{ $json.approval.html }}" });
  });

  it("refuse un message sans jeton, ou venu de la page d’un autre site", () => {
    expect(settings("Essai sans boîte mail")).toMatchObject({
      authentication: "headerAuth",
      options: { allowedOrigins: "http://localhost:5678" },
    });
  });
});
