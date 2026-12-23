/** Dépose un message de la démo dans n8n : `npm run n8n:essai -- odeur-de-gaz`. */
import { EXAMPLES } from "@/lib/messages";

import { AUTHORIZATION } from "./jeton";

const id = process.argv[2] ?? "salle-de-bain";
const example = EXAMPLES.find((entry) => entry.id === id);
if (!example) {
  console.error(`Message inconnu. Au choix : ${EXAMPLES.map((entry) => entry.id).join(", ")}`);
  process.exit(1);
}

const response = await fetch("http://localhost:5678/webhook/demande", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: AUTHORIZATION },
  body: JSON.stringify(example),
}).catch(() => null);

console.log(
  response?.ok
    ? `Message de ${example.sender} déposé. La suite arrive dans la boîte de l’accueil : http://localhost:8025`
    : "n8n ne répond pas. Lancez d’abord : npm run n8n:start",
);
