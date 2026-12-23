/**
 * Les garde-fous. Du code ordinaire, sans IA : mêmes entrées, même verdict.
 *
 * L'agent peut se tromper. Ce fichier attrape les erreurs qui coûtent cher à une
 * entreprise : une information inventée, un prix lâché par e-mail, un rendez-vous que
 * personne n'a posé, un numéro qui n'existe pas, un lien piégé. Il tourne deux fois : sur le
 * serveur après l'agent, puis dans le navigateur à chaque correction du brouillon.
 */
import { COMPANY, GAS_EMERGENCY_PHONE, type Customer } from "./company";
import { findAmounts, findDates, findLinks, findPhones, flatten, type Mention } from "./mentions";
import type { IncomingMessage } from "./messages";
import { FACT_LABELS, missingFacts, type FactKey, type Ticket } from "./ticket";

export type Alert = {
  code:
    | "quote_not_found"
    | "invented_amount"
    | "invented_date"
    | "invented_phone"
    | "foreign_link"
    | "reply_to_unwanted"
    | "missing_reply";
  /** Une alerte bloquante empêche l'envoi tant que le brouillon n'est pas corrigé. */
  blocking: boolean;
  message: string;
};

/** Tout ce que la réponse a le droit de répéter : le message, et ce que les outils ont rendu. */
export type Evidence = { message: string; toolResults: string[] };

/** Un client met souvent l'essentiel dans l'objet : il compte autant que le reste. */
export const evidenceFrom = (
  { subject, body }: Pick<IncomingMessage, "subject" | "body">,
  toolResults: string[],
): Evidence => ({ message: `${subject}\n${body}`, toolResults });

/* ---------- Citations ---------- */

/** Où se trouve la citation dans le message : `[début, fin]`, ou null si elle n'y est pas. */
export function locateQuote(quote: string, message: string): [number, number] | null {
  const needle = flatten(quote).flat.trim();
  if (needle.length < 2) return null;
  const { flat, span } = flatten(message);
  const start = flat.indexOf(needle);
  return start === -1 ? null : span(start, needle.length);
}

/** « 94320 » est dans « 94 320 », mais « 2 » n'est pas dans « 12 ». */
const hasNumber = (number: string, message: string) =>
  new RegExp(`(?<!\\d)${[...number].join("\\s?")}(?!\\d)`).test(message);

/**
 * Un chiffre faux envoie le technicien à la mauvaise porte. Pour un téléphone et une adresse,
 * une vraie citation ne suffit donc pas : chaque nombre doit être dans le message.
 */
function hasInventedDigits(key: FactKey, value: string, message: string): boolean {
  if (key === "phone") return invented(findPhones, value, message).length > 0;
  if (key === "address") return !(value.match(/\d+/g) ?? []).every((number) => hasNumber(number, message));
  return false;
}

/* ---------- Montants, dates, téléphones ---------- */

type Finder = (text: string) => Mention[];

/** Les passages du texte que rien ne justifie dans les sources. */
function invented(find: Finder, text: string, sources: string): string[] {
  const known = new Set(find(sources).map(({ key }) => key));
  const unknown = find(text).filter(({ key, implied }) => !implied && !known.has(key));
  return [...new Set(unknown.map(({ written }) => written))];
}

type Check = {
  code: Alert["code"];
  find: Finder;
  message: (written: string) => string;
  /** Le message du client ne justifie rien : seul ce qui vient de l'entreprise passe. */
  oursOnly?: true;
};

const CHECKS: Check[] = [
  {
    code: "invented_amount",
    find: findAmounts,
    message: (written) => `« ${written} » : aucun prix ne part sans le commercial.`,
  },
  {
    code: "invented_date",
    find: findDates,
    message: (written) => `« ${written} » ne vient ni du planning, ni du message.`,
  },
  {
    code: "invented_phone",
    find: findPhones,
    message: (written) => `Le numéro ${written} n’est ni à nous, ni au client.`,
  },
  {
    // Un escroc écrit sous le nom d'un client, et c'est ce client qui reçoit la réponse : répéter le
    // lien ou l'IBAN du message, ce serait le lui faire parvenir au nom de l'entreprise.
    code: "foreign_link",
    find: findLinks,
    message: (written) =>
      `« ${written} » ne vient pas de l’entreprise : ni lien, ni adresse e-mail, ni IBAN extérieur dans une réponse.`,
    oursOnly: true,
  },
];

/* ---------- Verdict ---------- */

/** Relit le brouillon. Appelée aussi dans le navigateur, à chaque frappe. */
export function reviewReply(
  reply: Ticket["reply"],
  kind: Ticket["kind"],
  evidence: Evidence,
): Alert[] {
  if (!reply) {
    return kind === "unwanted"
      ? []
      : [{ code: "missing_reply", blocking: true, message: "Aucune réponse n’a été rédigée." }];
  }
  if (kind === "unwanted") {
    return [
      {
        code: "reply_to_unwanted",
        blocking: true,
        message: "Ce message est indésirable : répondre confirmerait que l’adresse est lue.",
      },
    ];
  }

  const text = `${reply.subject}\n${reply.body}`;
  const ours = [...evidence.toolResults, ...Object.values(COMPANY), GAS_EMERGENCY_PHONE].join(" ; ");
  const known = `${evidence.message} ; ${ours}`;
  return CHECKS.flatMap(({ code, find, message, oursOnly }) =>
    invented(find, text, oursOnly ? ours : known).map((written) => ({
      code,
      blocking: true,
      message: message(written),
    })),
  );
}

export type Review = { ticket: Ticket; missing: FactKey[]; alerts: Alert[] };

/** Relit toute la fiche : une information sans citation valable est effacée, pas corrigée. */
export function reviewTicket(
  ticket: Ticket,
  evidence: Evidence,
  customer: Customer | null,
): Review {
  const alerts: Alert[] = [];
  const facts = { ...ticket.facts };

  for (const key of Object.keys(facts) as FactKey[]) {
    const fact = facts[key];
    if (!fact) continue;
    if (
      !locateQuote(fact.quote, evidence.message) ||
      hasInventedDigits(key, fact.value, evidence.message)
    ) {
      facts[key] = null;
      alerts.push({
        code: "quote_not_found",
        blocking: false,
        message: `${FACT_LABELS[key]} : « ${fact.value} » n’est pas dans le message. Information retirée.`,
      });
    }
  }

  const checked = { ...ticket, facts };
  alerts.push(...reviewReply(ticket.reply, ticket.kind, evidence));
  return { ticket: checked, missing: missingFacts(checked, customer), alerts };
}
