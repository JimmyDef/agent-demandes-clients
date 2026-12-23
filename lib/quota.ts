import { getCache } from "@vercel/functions";

/** À quatre centimes le message, vingt par jour coûtent moins d'un dollar. */
const DEFAULT_LIMIT = 20;

const DAY = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Europe/Paris" });

/**
 * Prend un message sur la réserve du jour, ou répond non si elle est vide.
 *
 * Le compteur est partagé entre les serveurs de Vercel, et tient en mémoire ailleurs. Des messages
 * arrivés au même instant peuvent le tromper de quelques unités. Le plafond qui ne se trompe pas
 * est la limite de dépense réglée dans la Console Claude.
 */
export async function takeFromQuota(): Promise<boolean> {
  const limit = Number(process.env.AGENT_DAILY_LIMIT || DEFAULT_LIMIT);
  const cache = getCache({ namespace: "messages-du-jour" });
  const today = DAY.format(new Date());
  const used = Number((await cache.get(today)) ?? 0);
  if (used >= limit) return false;
  await cache.set(today, used + 1, { ttl: 24 * 60 * 60 });
  return true;
}
