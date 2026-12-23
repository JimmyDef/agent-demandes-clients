import { z } from "zod";

import type { Customer } from "./company";

export const KINDS = [
  "quote",
  "repair",
  "maintenance",
  "follow_up",
  "complaint",
  "admin",
  "other",
  "unwanted",
] as const;
export const URGENCIES = ["now", "this_week", "normal"] as const;
export const ASSIGNEES = ["on_call", "sales", "manager", "office"] as const;

const Fact = z.object({
  value: z.string().describe("L’information, mise au propre"),
  quote: z
    .string()
    .describe("Le passage du message qui la contient, copié mot pour mot"),
});

/** Ce que l'agent rend. Chaque information cite sa source : `checks.ts` vérifie la citation. */
export const TicketSchema = z.object({
  kind: z.enum(KINDS),
  urgency: z.enum(URGENCIES),
  summary: z
    .string()
    .describe("Une phrase, pour la personne qui va traiter la demande"),
  facts: z.object({
    name: Fact.nullable(),
    phone: Fact.nullable(),
    address: Fact.nullable(),
    need: Fact.nullable().describe("Ce que la personne demande"),
    equipment: Fact.nullable().describe("L’appareil ou l’installation concernés"),
    availability: Fact.nullable().describe("Quand la personne est disponible ou le délai souhaité"),
  }),
  assignee: z.enum(ASSIGNEES),
  reply: z
    .object({ subject: z.string(), body: z.string() })
    .nullable()
    .describe("Le brouillon de réponse, ou null si aucune réponse ne doit partir"),
  note: z
    .string()
    .nullable()
    .describe("Ce que la personne doit savoir avant d’envoyer, sinon null"),
});

export type Ticket = z.infer<typeof TicketSchema>;
export type FactKey = keyof Ticket["facts"];
export type Kind = Ticket["kind"];

/** Ce qu'il faut pour avancer. La règle vit dans le code : l'agent rédige, il ne la décide pas. */
const REQUIRED_FACTS: Record<Kind, FactKey[]> = {
  quote: ["name", "phone", "address", "need"],
  repair: ["name", "phone", "address", "need"],
  maintenance: ["name", "phone", "address"],
  follow_up: ["name"],
  complaint: ["name", "phone", "need"],
  admin: ["name"],
  other: [],
  unwanted: [],
};

/** Ce qui manque encore, une fois retiré ce que la fiche client contient déjà. */
export function missingFacts(ticket: Ticket, customer: Customer | null): FactKey[] {
  const known: FactKey[] = customer ? ["name", "phone", "address"] : [];
  return REQUIRED_FACTS[ticket.kind].filter(
    (key) => !ticket.facts[key] && !known.includes(key),
  );
}

export const KIND_LABELS: Record<Kind, string> = {
  quote: "Devis",
  repair: "Dépannage",
  maintenance: "Entretien",
  follow_up: "Suivi",
  complaint: "Réclamation",
  admin: "Administratif",
  other: "Autre",
  unwanted: "Indésirable",
};

export const URGENCY_LABELS: Record<Ticket["urgency"], string> = {
  now: "Tout de suite",
  this_week: "Cette semaine",
  normal: "Sans urgence",
};

export const ASSIGNEE_LABELS: Record<Ticket["assignee"], string> = {
  on_call: "Technicien d’astreinte",
  sales: "Commercial",
  manager: "Responsable",
  office: "Accueil",
};

export const FACT_LABELS: Record<FactKey, string> = {
  name: "Nom",
  phone: "Téléphone",
  address: "Adresse",
  need: "Demande",
  equipment: "Installation",
  availability: "Disponibilité",
};
