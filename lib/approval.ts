import type { AgentRun } from "./agent";
import type { IncomingMessage } from "./messages";
import { ASSIGNEE_LABELS, FACT_LABELS, KIND_LABELS, URGENCY_LABELS, type FactKey } from "./ticket";

/**
 * Le résumé envoyé à la personne qui valide, quand la validation se fait par e-mail (n8n).
 * `canSend` est faux dès qu'une alerte bloque : l'automatisation n'offre alors pas de bouton d'envoi.
 */
export type Approval = { canSend: boolean; subject: string; text: string };

export function toApproval(message: IncomingMessage, run: AgentRun): Approval {
  const original = `Message reçu de ${message.from}\nObjet : ${message.subject}\n\n${message.body}`;

  if (run.status === "manual") {
    return {
      canSend: false,
      subject: `[À traiter à la main] ${message.subject}`,
      text: `${run.reason}\nLe message est intact, il n’attend que vous.\n\n${original}`,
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
    subject: `[${URGENCY_LABELS[ticket.urgency]}] ${KIND_LABELS[ticket.kind]} : ${message.subject}`,
    text: sections.filter(Boolean).join("\n\n────────\n\n"),
  };
}
