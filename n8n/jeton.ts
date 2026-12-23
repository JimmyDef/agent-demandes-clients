import access from "./acces-essai.json";

/** L'en-tête qui porte le jeton d'essai, lu là où n8n le lit aussi. Le jeton est public : à changer avant tout vrai usage. */
export const AUTHORIZATION = access.find(({ type }) => type === "httpHeaderAuth")!.data.value!;
