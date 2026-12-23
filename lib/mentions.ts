/**
 * Reconnaît les montants, les dates et les numéros dans du français courant.
 *
 * Chaque mention reçoit une clé, la même pour toutes ses écritures : « 12/01 » et
 * « 12 janvier », « 4 500 € » et « 4500 EUR ». Une réponse invente quelque chose quand
 * elle contient une clé que ses sources n'ont pas.
 */
export type Mention = {
  key: string;
  /** Le passage tel qu'il est écrit, pour le montrer à la personne. */
  written: string;
  /** Sert de source sans être vérifié : dans « jeudi 14 janvier », c'est la date qui compte. */
  implied?: boolean;
};

/* ---------- Mise à plat ---------- */

function simplify(char: string): string {
  if (/[a-z0-9]/.test(char)) return char;
  if (/\s/.test(char)) return " ";
  if (/[’‘ʼ]/.test(char)) return "'";
  if (/[“”«»]/.test(char)) return '"';
  if (/[‐‑–—]/.test(char)) return "-";
  // Selon l'appareil, « é » est une lettre, ou un « e » suivi d'un accent : on ne garde que la lettre.
  return char.normalize("NFD").replace(/[\p{M}\p{Cf}]/gu, "").toLowerCase().charAt(0);
}

/** Minuscules sans accents, espaces regroupés, ponctuation unifiée. `span` retrouve l'endroit d'origine. */
export function flatten(text: string) {
  let flat = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = simplify(text[i]);
    if (char === "" || (char === " " && (flat === "" || flat.endsWith(" ")))) continue;
    flat += char;
    origin.push(i);
  }

  const span = (start: number, length: number): [number, number] => {
    let end = origin[start + length - 1] + 1;
    while (/\p{M}/u.test(text.charAt(end))) end++;
    return [origin[start], end];
  };
  return { flat, span };
}

/** Un motif, et ce qu'il faut en retenir. Les motifs lisent le texte mis à plat : « à » y devient « a ». */
type Rule = [pattern: RegExp, read: (...match: string[]) => (string | { key: string; implied: true })[]];

function scan(text: string, rules: Rule[], ignore = /$^/g): Mention[] {
  const { flat, span } = flatten(text);
  const readable = flat.replace(ignore, (match) => "·".repeat(match.length));
  return rules.flatMap(([pattern, read]) =>
    [...readable.matchAll(pattern)].flatMap((match) => {
      const written = text.slice(...span(match.index, match[0].length));
      return read(...match).map((found) =>
        typeof found === "string" ? { key: found, written } : { ...found, written },
      );
    }),
  );
}

/* ---------- Montants ---------- */

const NUMBER = String.raw`(?<!\d)(?:\d{1,3}(?:[ .]\d{3}){1,4}(?:,\d{1,2})?|\d+(?:[.,]\d{1,3})?)`;
const COUNT =
  "(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille)";
const ROUGHLY = `(?:${COUNT}|quelques|plusieurs|milliers?|(?:diz|quinz|vingt|trent|quarant|cinquant|soixant|cent)aines?)`;

/** Trois chiffres après un point ou une virgule sont des milliers, pas des centimes. */
const toNumber = (written: string) =>
  Number(written.replace(/ |[.,](?=\d{3}(?:\D|$))/g, "").replace(",", "."));

const AMOUNTS: Rule[] = [
  // « 4 500 € », « 4500 EUR », « 4,5 k€ », « 4500 HT », « entre 4 000 et 5 000 € »
  [
    new RegExp(`(?:(${NUMBER}) ?(?:a|et|ou|-) ?)?(${NUMBER}) ?(k)? ?(?:€|(?:euros?|eur|ht|ttc)\\b)`, "g"),
    (_, from, to, thousands) =>
      [from, to].filter(Boolean).map((number) => `${toNumber(number) * (thousands ? 1000 : 1)} €`),
  ],
  // « € 4500 »
  [new RegExp(`(?<!\\d ?k? ?)(?:€|\\beur) ?(${NUMBER})`, "g"), (_, number) => [`${toNumber(number)} €`]],
  // « cinq mille euros », « une centaine d'euros »
  [
    new RegExp(`\\b${ROUGHLY}(?:[ -](?:et[ -])?${ROUGHLY}){0,8} (?:d')?(?:€|euros?\\b)`, "g"),
    (amount) => [amount],
  ],
  // « 10 % », « 10 pour cent »
  [new RegExp(`(${NUMBER}) ?(?:%|pour ?cent\\b)`, "g"), (_, number) => [`${toNumber(number)} %`]],
];

export const findAmounts = (text: string) => scan(text, AMOUNTS);

/* ---------- Dates et heures ---------- */

const MONTHS = ["jan", "fev", "mar", "avr", "mai", "juin", "juil", "aou", "sep", "oct", "nov", "dec"];
const MONTH =
  "(?:janv(?:ier)?|fevr?(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\\b";
const WEEKDAY = "(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)";
const DAY = "\\d{1,2}(?:er)?";

/** Une date connue permet aussi de dire « le 14 ». Un jour qui n'existe pas n'est pas une date. */
function onDay(written: string, month: number): ReturnType<Rule[1]> {
  const day = parseInt(written);
  if (day < 1 || day > 31 || month < 1 || month > 12) return [];
  return [`${day}/${month}`, { key: `le ${day}`, implied: true }];
}

const atTime = (hour: string, minutes = "00") => `${+hour}h${minutes === "00" ? "" : minutes}`;

const DATES: Rule[] = [
  // « 14 janvier », « 1er févr. », « les 14, 15 et 18 janvier »
  [
    new RegExp(`\\b((?:${DAY}(?:,| et| ou| au| a| ?-) ?){0,6})(${DAY}) (${MONTH})`, "g"),
    (_, others, day, name) => {
      const month = MONTHS.findIndex((start) => name.startsWith(start)) + 1;
      return [...(others.match(/\d+/g) ?? []), day].flatMap((each) => onDay(each, month));
    },
  ],
  // « 14/01 », « 14/01/2027 », « 14.01.2027 »
  [
    /\b(\d{1,2})(?:\/(\d{1,2})(?:\/\d{2,4})?|[.-](\d{1,2})[.-]\d{4})\b/g,
    (_, day, slash, dot) => onDay(day, +(slash ?? dot)),
  ],
  // « 2027-01-14 »
  [/\b\d{4}-(\d{2})-(\d{2})\b/g, (_, month, day) => onDay(day, +month)],
  // « jeudi », vérifié seulement quand aucune date ne le suit
  [
    new RegExp(`\\b(${WEEKDAY})\\b( ${DAY} ${MONTH}| \\d{1,2}/\\d)?`, "g"),
    (_, weekday, date) => [date ? { key: weekday, implied: true } : weekday],
  ],
  // « le 14 » ou « jeudi 14 », sans le mois. « Appelez le 18 ou le 112 » : ce sont les secours
  [
    new RegExp(
      `(?<!(?:appel|compos)\\w* (?:le \\d{2,3}(?:,| ou| et) )?)\\b(?:le|${WEEKDAY}) (${DAY})(?= (?:a|et|ou|au|entre|de|des|matin|dans|prochain)\\b|[.,;:!?)](?!\\d)| ?$)`,
      "g",
    ),
    (_, day) => [`le ${parseInt(day)}`],
  ],
  // « demain », « cet après-midi », « la semaine prochaine »
  [
    /\b(?:apres-demain|demain|aujourd'hui|ce (?:matin|soir|week-end)|cet apres-midi|cette semaine|(?:semaine|mois) prochaine?|dans la (?:journee|matinee|soiree))\b/g,
    (moment) => [moment],
  ],
  // « sous 8 jours », « dans deux heures »
  [
    new RegExp(
      `\\b(?:sous|dans|d'ici)(?: les)? ((?:\\d{1,2}|${COUNT}) (?:jours?|semaines?|mois)|${COUNT} heures?)\\b`,
      "g",
    ),
    (_, delay) => [delay],
  ],
  // « 14 h », « 14h30 », « 14 heures 30 »
  [
    new RegExp(`\\b(\\d{1,2}) ?h(?:eures?)?(?: ?(\\d{2})(?! ${MONTH}))?\\b`, "g"),
    (_, hour, minutes) => [atTime(hour, minutes)],
  ],
  // « 14:30 »
  [/\b(\d{1,2}):(\d{2})\b/g, (_, hour, minutes) => [atTime(hour, minutes)]],
  // Le 9 de « entre 9 et 10 h »
  [/\b(?:de|entre) (\d{1,2})(?= (?:a|et) \d{1,2} ?h)/g, (_, hour) => [atTime(hour)]],
  // « midi », mais pas celui de « l'après-midi »
  [/(?<!apres-)\b(midi|minuit)\b/g, (_, name) => [atTime(name === "midi" ? "12" : "0")]],
];

/** L'air d'une date, sans en être une : « 24h/24 », « 7 jours sur 7 », « 1/2 journée ». */
const NOT_DATES =
  /(?<!\b(?:le|du|au) )\b(?:24 ?(?:h(?:eures)?)? ?(?:\/|sur) ?(?:24|7)|7 ?(?:j(?:ours)?)? ?(?:\/|sur) ?7|[13]\/[24] (?:d')?(?:h|journee))/g;

export const findDates = (text: string) => scan(text, DATES, NOT_DATES);

/* ---------- Téléphones ---------- */

const PHONES: Rule[] = [
  // « 06 39 98 41 27 », « +33 (0)6.39.98.41.27 », et ceux où un chiffre manque ou dépasse
  [
    /(?:(?:\+|\b00)33[ .-]?(?:\(0\) ?)?|\b0)((?:[ .-]?\d){9}|(?:[ .-]?\d){10,12}|(?:[ .-]?\d){8})(?!\d)/g,
    (_, digits) => [`0${digits.replace(/\D/g, "")}`],
  ],
];

export const findPhones = (text: string) => scan(text, PHONES);
