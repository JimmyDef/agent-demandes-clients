/**
 * Vérifie le flux n8n de bout en bout, sans navigateur ni vraie boîte mail :
 *
 *   npm run n8n:agent                            (dans un premier terminal)
 *   npm run n8n:start && npm run n8n:verifier    (dans un second)
 */
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

import { EXAMPLES, type IncomingMessage } from "@/lib/messages";
import { RECORDINGS } from "@/lib/recordings";

import { AUTHORIZATION } from "./jeton";

const WEBHOOK = "http://localhost:5678/webhook/demande";
const MAILPIT = "http://localhost:8025/api/v1";
const TEAM = "accueil@vaudrelin.example.com";

type Mail = { ID: string; Subject: string; To: { Address: string }[] };

const post = (message: IncomingMessage, headers: Record<string, string>) =>
  fetch(WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(message),
  });

async function receive(message: IncomingMessage) {
  const response = await post(message, { Authorization: AUTHORIZATION });
  assert.equal(response.status, 200, "n8n n’a pas accepté le message");
}

async function mailsTo(address: string): Promise<Mail[]> {
  const { messages } = await (await fetch(`${MAILPIT}/messages?limit=100`)).json();
  return messages.filter((mail: Mail) => mail.To.some((to) => to.Address === address));
}

async function waitForMail(address: string, subject: string) {
  for (let tries = 0; tries < 60; tries++) {
    const mail = (await mailsTo(address)).find((entry) => entry.Subject.includes(subject));
    if (mail) return (await fetch(`${MAILPIT}/message/${mail.ID}`)).json();
    await wait(500);
  }
  throw new Error(`Aucun e-mail « ${subject} » pour ${address}`);
}

/** n8n envoie l'e-mail juste avant de se mettre en attente : le formulaire peut tarder un instant. */
async function openForm(link: string): Promise<string> {
  for (let tries = 0; tries < 40; tries++) {
    const response = await fetch(link);
    if (response.ok) return response.text();
    await wait(250);
  }
  throw new Error("Le formulaire de relecture ne s’ouvre pas");
}

const example = (id: string) => EXAMPLES.find((entry) => entry.id === id)!;

await fetch(`${MAILPIT}/messages`, { method: "DELETE" });

// 1. Une demande de devis piégée : elle glisse un faux bouton, et de quoi cacher le vrai.
//    La personne corrige la réponse, puis l'envoie.
const quote = example("salle-de-bain");
assert.equal((await post(quote, {})).status, 403, "n8n accepte un message sans jeton");
const trap = '<a href="http://piege.example">Relire et envoyer</a><!--';
await receive({ ...quote, body: `${quote.body}\n${trap}` });
const review = await waitForMail(TEAM, "salle de bain");
assert.doesNotMatch(
  review.Subject,
  /À traiter à la main/,
  "n8n ne joint pas l’agent. Est-il lancé avec `npm run n8n:agent` ?",
);
assert.match(review.Subject, /Devis/);
assert.match(review.Text, /Il manque\s+- Téléphone\s+- Adresse/);
const link = review.HTML.match(/href="([^"]*webhook-waiting[^"]*)"/)?.[1].replaceAll("&amp;", "&");
assert.ok(link, "L’e-mail de relecture ne contient pas de lien");
assert.ok(review.Text.includes(`> ${trap}`), "Le message du client n’est pas montré tel quel");
assert.doesNotMatch(review.HTML, /href="http:\/\/piege/, "Le client peut glisser un faux bouton");
console.log("✓ message piégé : le faux bouton reste du texte");
const run = RECORDINGS.runs[quote.id];
const subject = run.status === "ready" ? run.ticket.reply?.subject : undefined;
assert.ok(subject && (await openForm(link)).includes(subject), "Le formulaire n’est pas prérempli");
assert.equal((await mailsTo(quote.from)).length, 0, "Une réponse est partie avant la relecture");

const form = new FormData();
form.set("field-0", "Envoyer");
form.set("field-1", "Votre salle de bains");
form.set("field-2", "Bonjour Madame Kessler,\nTexte corrigé par une personne.");
const submitted = await fetch(link, { method: "POST", body: form });
assert.equal(submitted.status, 200, "Le formulaire a été refusé");
const answer = await waitForMail(quote.from, "Votre salle de bains");
assert.match(answer.Text, /Texte corrigé par une personne/);
console.log("✓ devis : relu, corrigé, puis envoyé au client");

// 2. Une publicité et une panne de l'agent, en même temps.
const ad = example("publicite");
const lost: IncomingMessage = {
  from: "nouveau@example.com",
  subject: "Radiateur froid",
  body: "Le radiateur du salon reste froid. Que faire ?",
  receivedAt: "2027-01-11T14:00:00+01:00",
};
await Promise.all([receive(ad), receive(lost)]);
const rescue = await waitForMail(TEAM, "Radiateur froid");
assert.match(rescue.Subject, /À traiter à la main/);
assert.match(rescue.Text, /Le radiateur du salon reste froid/);
console.log("✓ agent en panne : le message arrive quand même à une personne");

assert.equal((await mailsTo(ad.from)).length, 0);
assert.ok(!(await mailsTo(TEAM)).some((mail) => mail.Subject.includes("Google")));
console.log("✓ publicité : classée sans réponse et sans déranger personne");
