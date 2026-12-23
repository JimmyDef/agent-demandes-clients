import type { AgentRun } from "./agent";
import type { IncomingMessage } from "./messages";
import { ASSIGNEE_LABELS, FACT_LABELS, KIND_LABELS, URGENCY_LABELS, type FactKey } from "./ticket";

/**
 * Le résumé envoyé à la personne qui valide, quand la validation se fait par e-mail (n8n).
 * `canSend` est faux dès qu'une alerte bloque : l'automatisation n'offre alors pas de bouton d'envoi.
 *
 * `html` est le même texte, pour l'e-mail qui porte le bouton de relecture. n8n y colle ce qu'on lui
 * donne : non protégé, le message d'un client pourrait cacher le vrai bouton et en montrer un faux.
 */
export type Approval = { canSend: boolean; subject: string; text: string; html: string };

export function toApproval(message: IncomingMessage, run: AgentRun): Approval {
  const subject = message.subject.replace(LINE_BREAKS, " ");
  const original = `Message reçu de ${message.from}\nObjet : ${subject}\n\n${quoted(message.body)}`;

  if (run.status === "manual") {
    return {
      canSend: false,
      subject: `[À traiter à la main] ${subject}`,
      ...bothWays(`${run.reason}\nLe message est intact, il n’attend que vous.\n\n${original}`),
    };
  }

  const { ticket, missing, alerts } = run;
  const facts = (Object.keys(ticket.facts) as FactKey[])
    .filter((key) => ticket.facts[key])
    .map((key) => `- ${FACT_LABELS[key]} : ${ticket.facts[key]!.value}`);

  const sections = [
    `${ticket.summary}\nPour : ${ASSIGNEE_LABELS[ticket.assignee]}`,
    facts.length > 0 && `Ce que dit le message\n${facts.join("\n")}`,
    missing.length > 0 && `Il manque\n${missing.map((key) => `- ${FACT_LABELS[key]}`).join("\n")}`,
    ticket.note && `À savoir\n${ticket.note}`,
    alerts.length > 0 && `Alertes\n${alerts.map((alert) => `- ${alert.message}`).join("\n")}`,
    ticket.reply && `Réponse proposée\nObjet : ${ticket.reply.subject}\n\n${ticket.reply.body}`,
    original,
  ];

  return {
    canSend: ticket.reply !== null && !alerts.some((alert) => alert.blocking),
    subject: `[${URGENCY_LABELS[ticket.urgency]}] ${KIND_LABELS[ticket.kind]} : ${subject}`,
    ...bothWays(sections.filter(Boolean).join("\n\n────────\n\n")),
  };
}

/** Tout ce qui fait passer à la ligne, y compris les caractères que personne ne tape. */
const LINE_BREAKS = /\r\n?|[\n\v\f\u0085\u2028\u2029]/g;

/** Chaque ligne du client porte sa marque : il ne peut pas imiter une section du résumé. */
const quoted = (body: string) => body.replace(LINE_BREAKS, "\n").replace(/^/gm, "> ");

/**
 * Des codes numériques, et non « &lt; » : n8n 3.7 défait les codes habituels juste avant l'envoi. Il
 * change aussi un « \n » tapé en toutes lettres en retour à la ligne, d'où l'antislash.
 */
const bothWays = (text: string) => ({
  text,
  html: text.replace(/[&<>"'\\]/g, (char) => `&#${char.charCodeAt(0)};`),
});
