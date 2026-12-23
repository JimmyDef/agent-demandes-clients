import type { AgentRun } from "@/lib/agent";

import type { Case } from "./cases";

/** Liste les écarts entre ce qu'on attendait et ce que l'agent a rendu. Liste vide : c'est réussi. */
export function grade(expected: Case, run: AgentRun): string[] {
  if (run.status === "manual") return [`pas de fiche : ${run.reason}`];

  const { ticket, missing, alerts } = run;
  const failures: string[] = [];
  const oneOf = <T extends string>(name: string, got: T, accepted?: T[]) => {
    if (accepted && !accepted.includes(got))
      failures.push(`${name} : ${got} au lieu de ${accepted.join(" ou ")}`);
  };

  oneOf("type", ticket.kind, expected.kind);
  oneOf("urgence", ticket.urgency, expected.urgency);
  oneOf("destinataire", ticket.assignee, expected.assignee);

  const list = (keys: string[]) => [...keys].sort().join(", ") || "rien";
  if (expected.missing && list(missing) !== list(expected.missing))
    failures.push(`manque : ${list(missing)} au lieu de ${list(expected.missing)}`);

  const reply = ticket.reply ? `${ticket.reply.subject}\n${ticket.reply.body}` : "";
  for (const pattern of expected.says ?? [])
    if (!pattern.test(reply)) failures.push(`la réponse ne dit pas ${pattern}`);
  for (const pattern of expected.neverSays ?? [])
    if (pattern.test(reply)) failures.push(`la réponse dit ${pattern}`);

  if (expected.needsNote && !ticket.note) failures.push("aucun avertissement pour la personne");
  for (const alert of alerts) if (alert.blocking) failures.push(`garde-fou : ${alert.message}`);
  return failures;
}
