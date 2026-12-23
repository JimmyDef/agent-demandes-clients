/**
 * L'entreprise de la démo. Tout est inventé : le nom ne correspond à aucune société
 * de l'annuaire, et les numéros sont pris dans les tranches que l'Arcep réserve aux
 * œuvres de fiction (01 99 00, 06 39 98).
 */
export const COMPANY = {
  name: "Vaudrelin Chauffage",
  trade: "chauffage, plomberie et salle de bains",
  city: "Choisy-le-Roi",
  phone: "01 99 00 45 10",
  signature: "L’équipe Vaudrelin Chauffage",
} as const;

/** Urgence Sécurité Gaz (GRDF), gratuit, jour et nuit. Le seul vrai numéro du projet. */
export const GAS_EMERGENCY_PHONE = "0 800 47 33 33";

/** Communes desservies, par code postal. */
export const SERVED_AREAS: Record<string, string> = {
  "94200": "Ivry-sur-Seine",
  "94310": "Orly",
  "94320": "Thiais",
  "94400": "Vitry-sur-Seine",
  "94550": "Chevilly-Larue",
  "94600": "Choisy-le-Roi",
  "94800": "Villejuif",
};

export type Customer = {
  email: string;
  name: string;
  phone: string;
  address: string;
  equipment: string;
  history: string[];
  nextVisit: string | null;
};

export const CUSTOMERS: Customer[] = [
  {
    email: "b.marchetti@example.com",
    name: "Bruno Marchetti",
    phone: "06 39 98 41 27",
    address: "8 allée des Trois-Merisiers, 94600 Choisy-le-Roi",
    equipment: "Chaudière gaz à condensation, posée en 2019",
    history: ["Entretien annuel, 14 janvier 2026"],
    nextVisit: null,
  },
  {
    email: "s.okello@example.com",
    name: "Sandra Okello",
    phone: "06 39 98 53 90",
    address: "31 rue du Moulin-Berthier, 94400 Vitry-sur-Seine",
    equipment: "Ballon thermodynamique 250 L, pose en cours",
    history: ["Pose du ballon, 8 janvier 2027"],
    nextVisit: "jeudi 14 janvier, de 8 h à 10 h",
  },
  {
    email: "paul.dervaux@example.com",
    name: "Paul Dervaux",
    phone: "06 39 98 70 15",
    address: "5 square Hector-Lamballe, 94320 Thiais",
    equipment: "Chauffe-eau électrique 200 L",
    history: ["Remplacement du groupe de sécurité, 5 janvier 2027"],
    nextVisit: null,
  },
];
