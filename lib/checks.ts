/**
 * Les garde-fous. Du code ordinaire, sans IA : mêmes entrées, même verdict.
 *
 * L'agent peut se tromper. Ce fichier attrape les erreurs qui coûtent cher à une
 * entreprise : une information inventée, un prix lâché par e-mail, un rendez-vous que
 * personne n'a posé, un numéro qui n'existe pas. Il tourne deux fois : sur le serveur
 * après l'agent, puis dans le navigateur à chaque correction du brouillon.
 */
import { COMPANY, GAS_EMERGENCY_PHONE, type Customer } from "./company";
import { FACT_LABELS, missingFacts, type FactKey, type Ticket } from "./ticket";

export type Alert = {
  code:
    | "quote_not_found"
    | "invented_amount"
    | "invented_date"
    | "invented_phone"
    | "reply_to_unwanted"
    | "missing_reply";
  /** Une alerte bloquante empêche l'envoi tant que le brouillon n'est pas corrigé. */
  blocking: boolean;
  message: string;
};

/** Tout ce que la réponse a le droit de répéter : le message, et ce que les outils ont rendu. */
export type Evidence = { message: string; toolResults: string[] };

/* ---------- Citations ---------- */

const isSpace = (char: string) => /[\s\u00a0\u202f]/.test(char);

/** Minuscules, espaces regroupés, apostrophes unifiées, avec la position d'origine de chaque caractère. */
function flatten(text: string): { flat: string; origin: number[] } {
  let flat = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (isSpace(char)) {
      if (flat.endsWith(" ") || flat === "") continue;
      flat += " ";
    } else {
      flat += /[’‘ʼ]/.test(char) ? "'" : char.toLowerCase().charAt(0);
    }
    origin.push(i);
  }
  return { flat, origin };
}

/** Où se trouve la citation dans le message : `[début, fin]`, ou null si elle n'y est pas. */
export function locateQuote(quote: string, message: string): [number, number] | null {
  const needle = flatten(quote).flat.trim();
  if (needle.length < 2) return null;
  const { flat, origin } = flatten(message);
  const start = flat.indexOf(needle);
  if (start === -1) return null;
  return [origin[start], origin[start + needle.length - 1] + 1];
}

/* ---------- Montants, dates, téléphones ---------- */

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const unspace = (text: string) => text.replace(/[\s\u00a0\u202f.]/g, "");

function findAmounts(text: string): string[] {
  return [...text.matchAll(/\d[\d\s\u00a0\u202f.,]*(?:€|euros?\b)/gi)].map((m) =>
    unspace(m[0]).toLowerCase().replace(/euros?$/, "€"),
  );
}

function findDates(text: string): Map<string, string> {
  const found = new Map<string, string>();
  const month = new RegExp(`(\\d{1,2})(?:er)?\\s+(${MONTHS.join("|")})`, "gi");
  for (const m of text.matchAll(month))
    found.set(`${+m[1]}/${MONTHS.indexOf(m[2].toLowerCase()) + 1}`, m[0]);
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\b(?!\/?\d)/g))
    found.set(`${+m[1]}/${+m[2]}`, m[0]);
  for (const m of text.matchAll(/\b(\d{1,2})\s?(?:h|:)\s?(\d{2})?(?!\w)/gi))
    found.set(`${+m[1]}h${m[2] && m[2] !== "00" ? m[2] : ""}`, m[0].trim());
  for (const m of text.matchAll(/après-demain|\bdemain\b|ce soir|aujourd['’]hui/gi))
    found.set(m[0].toLowerCase().replace("’", "'"), m[0]);
  return found;
}

function findPhones(text: string): string[] {
  return [...text.matchAll(/(?:\+33\s?|\b0)\s?\d(?:[\s\u00a0\u202f.-]?\d){7,9}\b/g)].map((m) =>
    unspace(m[0]).replace(/-/g, "").replace(/^\+33/, "0"),
  );
}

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
  const sources = [evidence.message, ...evidence.toolResults].join("\n");
  const alerts: Alert[] = [];

  const knownAmounts = new Set(findAmounts(sources));
  for (const amount of new Set(findAmounts(text)))
    if (!knownAmounts.has(amount))
      alerts.push({
        code: "invented_amount",
        blocking: true,
        message: `« ${amount.replace("€", " €")} » : aucun prix ne part sans le commercial.`,
      });

  const knownDates = findDates(sources);
  for (const [key, written] of findDates(text))
    if (!knownDates.has(key))
      alerts.push({
        code: "invented_date",
        blocking: true,
        message: `« ${written} » ne vient ni du planning, ni du message.`,
      });

  const knownPhones = new Set([
    ...findPhones(sources),
    unspace(COMPANY.phone),
    unspace(GAS_EMERGENCY_PHONE),
  ]);
  for (const phone of new Set(findPhones(text)))
    if (!knownPhones.has(phone))
      alerts.push({
        code: "invented_phone",
        blocking: true,
        message: `Le numéro ${phone} n’est ni à nous, ni au client.`,
      });

  return alerts;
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
    if (fact && !locateQuote(fact.quote, evidence.message)) {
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
