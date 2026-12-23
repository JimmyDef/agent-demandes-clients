import type { AgentRun, Usage } from "./agent";

/** Dollars par million de jetons (tarifs publics d'Anthropic, décembre 2026). */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};

/** Écrire dans le cache coûte un quart de plus que lire normalement. */
const CACHE_WRITE = 1.25;

/** Coût d'une demande en dollars, ou null si le modèle n'est pas dans la grille. */
export function costOf(model: string, usage: Usage): number | null {
  const price = PRICES[model];
  if (!price) return null;
  return (
    (usage.inputTokens * price.input +
      usage.cacheWriteTokens * price.input * CACHE_WRITE +
      usage.cacheReadTokens * price.cacheRead +
      usage.outputTokens * price.output) /
    1_000_000
  );
}

const DOLLARS = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 2,
});

/** « 3 échanges avec le modèle, 0,049 $US au total. » */
export function describeCost({ model, usage }: AgentRun): string | null {
  const cost = costOf(model, usage);
  return cost === null
    ? null
    : `${usage.turns} ${usage.turns > 1 ? "échanges" : "échange"} avec le modèle, ${DOLLARS.format(cost)} au total.`;
}
