/** Jours fériés à date fixe, en mois et jour. */
const FIXED = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"];

/** Lundi de Pâques, Ascension et lundi de Pentecôte, en jours après Pâques. */
const AFTER_EASTER = [1, 39, 50];

/** Dimanche de Pâques, par la formule de Gauss. Valable jusqu'en 2099. */
export function easter(year: number): Date {
  const d = (19 * (year % 19) + 24) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) + 6 * d + 5) % 7;
  const tooLate = e === 6 && (d === 29 || (d === 28 && year % 19 > 10));
  return new Date(Date.UTC(year, 2, 22 + d + e - (tooLate ? 7 : 0)));
}

/** Ce jour est-il férié en France ? La date se lit en temps universel. */
export function isHoliday(date: Date): boolean {
  const [year, month, day] = [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
  const sinceEaster = (Date.UTC(year, month, day) - easter(year).getTime()) / 86_400_000;
  return FIXED.includes(date.toISOString().slice(5, 10)) || AFTER_EASTER.includes(sinceEaster);
}
