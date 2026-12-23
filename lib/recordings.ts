import recordings from "@/demo/recordings.json";

import type { AgentRun } from "./agent";

/**
 * Les réponses des huit messages de la démo. Les montrer n'appelle jamais le modèle : pas
 * de facture ouverte à tous les vents, et le même résultat pour chaque visiteur.
 *
 * `source` dit d'où elles viennent, et l'écran l'affiche :
 * - "model" : enregistrées avec `npm run record`, sans retouche ;
 * - "sample" : écrites à la main pour développer, en attendant un enregistrement.
 */
export type Recordings = {
  source: "model" | "sample";
  recordedAt: string;
  runs: Record<string, AgentRun>;
};

export const RECORDINGS = recordings as unknown as Recordings;
