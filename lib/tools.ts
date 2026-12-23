import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { CUSTOMERS, SERVED_AREAS, type Customer } from "./company";
import { isHoliday } from "./holidays";

/**
 * Les outils de l'agent. Ils lisent, ils n'écrivent rien : aucun n'envoie d'e-mail,
 * aucun ne modifie le planning. Même trompé par un message piégé, l'agent n'a pas de
 * quoi faire de dégâts.
 *
 * Pour brancher la vraie entreprise, il suffit de remplacer le corps de ces trois
 * fonctions par des appels au CRM et à l'agenda.
 */
export type ToolContext = { senderEmail: string; receivedAt: string };

export type ToolOutcome = {
  /** Ce qui repart vers l'agent. */
  result: string;
  /** La même chose, dite à la personne qui valide. */
  label: string;
  customer?: Customer;
};

type AgentTool = {
  description: string;
  input: z.ZodObject;
  run: (input: never, context: ToolContext) => ToolOutcome;
};

function defineTool<Shape extends z.ZodRawShape>(tool: {
  description: string;
  input: z.ZodObject<Shape>;
  run: (input: z.infer<z.ZodObject<Shape>>, context: ToolContext) => ToolOutcome;
}): AgentTool {
  return tool as unknown as AgentTool;
}

/** Premier jour proposé, nombre de jours, et créneaux de chacun, en heures. */
const SLOT_RULES = {
  repair: { firstDay: 0, days: 2, hours: [[10, 12], [16, 18]] },
  visit: { firstDay: 3, days: 3, hours: [[9, 10]] },
  maintenance: { firstDay: 6, days: 3, hours: [[14, 16]] },
} as const;

const DAY = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

/** La date et l'heure à Paris, quel que soit le fuseau du serveur : « 2027-01-11 07:12 ». */
const PARIS = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** Un planning inventé mais stable : les prochains jours ouvrés après le message. */
function openSlots(reason: keyof typeof SLOT_RULES, receivedAt: string): string[] {
  const { firstDay, days, hours } = SLOT_RULES[reason];
  const [today, now] = PARIS.format(new Date(receivedAt)).split(" ");
  const slots: string[] = [];

  // À midi, on est le même jour à Paris et sur le serveur.
  const date = new Date(`${today}T12:00:00Z`);
  for (let workday = 0; workday < firstDay + days; date.setUTCDate(date.getUTCDate() + 1)) {
    if ([0, 6].includes(date.getUTCDay()) || isHoliday(date)) continue;
    const isToday = date.toISOString().startsWith(today);
    for (const [from, to] of workday >= firstDay ? hours : [])
      if (!isToday || from > parseInt(now)) slots.push(`${DAY.format(date)}, de ${from} h à ${to} h`);
    workday++;
  }
  return slots;
}

export const TOOLS: Record<string, AgentTool> = {
  lookup_customer: defineTool({
    description:
      "Retrouve la fiche client de l’expéditeur : coordonnées, installation, passages précédents et prochain passage prévu. À appeler pour chaque message d’un particulier. Ne prend aucun paramètre : la recherche se fait sur l’adresse d’expédition, jamais sur un nom cité dans le message.",
    // L'adresse vient de l'enveloppe, pas du modèle : un message ne peut pas demander la fiche d'un autre.
    input: z.object({}),
    run: (_input, { senderEmail }) => {
      const customer = CUSTOMERS.find(
        (entry) => entry.email.toLowerCase() === senderEmail.trim().toLowerCase(),
      );
      return customer
        ? {
            result: JSON.stringify({ found: true, customer }),
            label: `Déjà client : ${customer.name}. ${customer.equipment}.`,
            customer,
          }
        : {
            result: JSON.stringify({ found: false }),
            label: "Expéditeur inconnu : pas encore client.",
          };
    },
  }),

  check_area: defineTool({
    description:
      "Dit si l’entreprise se déplace dans une commune. À appeler pour un devis, un dépannage ou un entretien dès que le code postal est connu.",
    input: z.object({
      postal_code: z.string().describe("Code postal français à cinq chiffres"),
    }),
    run: ({ postal_code }) => {
      const city = SERVED_AREAS.get(postal_code.replace(/\s/g, ""));
      return {
        result: JSON.stringify({ served: Boolean(city), city: city ?? null }),
        label: city
          ? `${postal_code} (${city}) : dans la zone d’intervention.`
          : `${postal_code} : hors de la zone d’intervention.`,
      };
    },
  }),

  list_slots: defineTool({
    description:
      "Donne les créneaux encore libres. À appeler avant de proposer un passage. Recopie les créneaux tels quels dans la réponse.",
    input: z.object({
      reason: z
        .enum(["repair", "visit", "maintenance"])
        .describe("repair : panne. visit : visite avant devis. maintenance : entretien."),
    }),
    run: ({ reason }, { receivedAt }) => {
      const slots = openSlots(reason, receivedAt);
      return {
        result: JSON.stringify({ slots }),
        label: `Créneaux libres : ${slots.join(" ; ")}.`,
      };
    },
  }),
};

export const TOOL_DEFINITIONS: Anthropic.Beta.Messages.BetaTool[] = Object.entries(TOOLS).map(
  ([name, tool]) => {
    const schema = z.toJSONSchema(tool.input);
    delete schema.$schema;
    return {
      name,
      description: tool.description,
      strict: true,
      input_schema: schema as Anthropic.Beta.Messages.BetaTool.InputSchema,
    };
  },
);

/** Exécute un appel. Une erreur repart vers l'agent, qui peut se corriger, au lieu de tout arrêter. */
export function runTool(
  name: string,
  input: unknown,
  context: ToolContext,
): ToolOutcome & { isError: boolean } {
  const tool = Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined;
  if (!tool)
    return { isError: true, result: `Outil inconnu : ${name}`, label: `Outil inconnu : ${name}` };
  const parsed = tool.input.safeParse(input);
  if (!parsed.success)
    return {
      isError: true,
      result: `Paramètres refusés : ${parsed.error.issues.map((issue) => issue.message).join(", ")}`,
      label: `Appel mal formé de ${name}, renvoyé à l’agent.`,
    };
  return { isError: false, ...tool.run(parsed.data as never, context) };
}
