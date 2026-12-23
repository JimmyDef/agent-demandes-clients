import { getCache } from "@vercel/functions";

/** À quatre centimes le message ordinaire, vingt par jour coûtent moins d'un dollar. */
const DEFAULT_LIMIT = 20;

const DAY = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Europe/Paris" });

/** Le dernier message en train d'être compté : le suivant attend qu'il ait fini. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Prend un message sur la réserve du jour, ou répond non si elle est vide.
 *
 * Un seul à la fois : des lectures simultanées verraient toutes le même nombre, et trois cents
 * messages envoyés d'un coup compteraient pour un. Vercel peut répartir les visiteurs sur plusieurs
 * serveurs, qui partagent le compteur mais pas cette file : le total peut alors dépasser un peu la
 * limite. Le pare-feu de Vercel contient ces rafales. Le plafond qui ne se trompe pas est la limite
 * de dépense réglée dans la Console Claude.
 */
export function takeFromQuota(): Promise<boolean> {
  const turn = queue.then(take);
  // Si le compteur tombe en panne, ce message est refusé, pas tous les suivants.
  queue = turn.catch(() => {});
  return turn;
}

async function take(): Promise<boolean> {
  const cache = getCache({ namespace: "messages-du-jour" });
  const today = DAY.format(new Date());
  const used = Number((await cache.get(today)) ?? 0);
  if (used >= dailyLimit()) return false;
  await cache.set(today, used + 1, { ttl: 24 * 60 * 60 });
  return true;
}

/** Un réglage illisible vaut la limite par défaut : « vingt » ne doit pas vouloir dire « sans limite ». */
function dailyLimit(): number {
  const asked = Number(process.env.AGENT_DAILY_LIMIT || DEFAULT_LIMIT);
  return Number.isNaN(asked) ? DEFAULT_LIMIT : asked;
}
