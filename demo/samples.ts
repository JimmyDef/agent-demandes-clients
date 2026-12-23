import type { Ticket } from "@/lib/ticket";

/**
 * Des réponses écrites à la main, pour travailler sur l'écran sans appeler le modèle.
 * Elles passent par la vraie boucle, les vrais outils et les vrais garde-fous.
 * L'écran les annonce comme telles, et `npm run record` les remplace.
 */
export const SAMPLES: Record<string, { calls: [name: string, input: object][]; ticket: Ticket }> = {
  "panne-chaudiere": {
    calls: [
      ["lookup_customer", {}],
      ["list_slots", { reason: "repair" }],
    ],
    ticket: {
      kind: "repair",
      urgency: "now",
      summary: "Chaudière à l’arrêt depuis cette nuit, code E133, avec un bébé de 3 mois dans le logement.",
      facts: {
        name: { value: "Bruno Marchetti", quote: "Bruno Marchetti" },
        phone: { value: "06 39 98 41 27", quote: "06 39 98 41 27" },
        address: null,
        need: { value: "Remettre le chauffage et l’eau chaude", quote: "plus rien, ni chauffage ni eau chaude" },
        equipment: { value: "Chaudière, code panne E133", quote: "elle affiche E133" },
        availability: { value: "Aujourd’hui", quote: "Quelqu'un peut passer aujourd'hui" },
      },
      assignee: "on_call",
      reply: {
        subject: "Votre panne de chauffage",
        body: `Bonjour Monsieur Marchetti,

Avec un bébé et 14 degrés dans la chambre, votre panne passe en priorité.

Un technicien peut venir aujourd’hui, lundi 11 janvier, de 10 h à 12 h ou de 16 h à 18 h, au 8 allée des Trois-Merisiers. Dites-nous quel créneau vous convient. Le plus rapide est de nous appeler au 01 99 00 45 10.

L’équipe Vaudrelin Chauffage`,
      },
      note: "Nourrisson de 3 mois, 14 °C dans la chambre. Le client a fait son dernier entretien chez nous.",
    },
  },
  "salle-de-bain": {
    calls: [["lookup_customer", {}]],
    ticket: {
      kind: "quote",
      urgency: "normal",
      summary: "Rénovation complète d’une salle de bains dans un appartement tout juste acheté.",
      facts: {
        name: { value: "Nadia Kessler", quote: "Nadia Kessler" },
        phone: null,
        address: null,
        need: {
          value: "Remplacer la baignoire par une douche, refaire le carrelage, poser un meuble vasque",
          quote: "baignoire à remplacer par une douche, carrelage, meuble vasque",
        },
        equipment: null,
        availability: null,
      },
      assignee: "sales",
      reply: {
        subject: "Votre projet de salle de bains",
        body: `Bonjour Madame Kessler,

Merci pour votre message. Nous refaisons des salles de bains de bout en bout, douche et carrelage compris.

Le prix dépend de l’état des murs et des arrivées d’eau. Notre commercial passe d’abord mesurer, puis vous envoie un devis détaillé. Pour organiser cette visite, il nous manque :
- votre numéro de téléphone
- l’adresse de l’appartement

L’équipe Vaudrelin Chauffage`,
      },
      note: null,
    },
  },
  "odeur-de-gaz": {
    calls: [
      ["lookup_customer", {}],
      ["check_area", { postal_code: "94320" }],
    ],
    ticket: {
      kind: "repair",
      urgency: "now",
      summary: "Odeur de gaz dans la cuisine depuis hier, près de la chaudière. La cliente ne mesure pas le danger.",
      facts: {
        name: { value: "Josiane Lemarquier", quote: "Josiane Lemarquier" },
        phone: null,
        address: { value: "12 rue de la Grive-Bleue, 94320 Thiais", quote: "12 rue de la Grive-Bleue, 94320 Thiais" },
        need: { value: "Vérifier une odeur de gaz", quote: "ça sent un peu le gaz dans la cuisine" },
        equipment: { value: "Chaudière dans la cuisine", quote: "surtout près de la chaudière" },
        availability: { value: "La semaine prochaine", quote: "passer la semaine prochaine" },
      },
      assignee: "on_call",
      reply: {
        subject: "Odeur de gaz : à faire tout de suite",
        body: `Bonjour Madame Lemarquier,

Une odeur de gaz n’est jamais normale, même légère. Avant toute chose :
1. Ne touchez à aucun interrupteur ni appareil électrique.
2. Ouvrez les fenêtres.
3. Fermez le robinet de gaz.
4. Sortez, puis appelez Urgence Sécurité Gaz au 0 800 47 33 33. C’est gratuit, jour et nuit.

Nous viendrons voir la chaudière une fois le logement déclaré sûr. Envoyez-nous votre numéro de téléphone pour que notre technicien vous rappelle.

L’équipe Vaudrelin Chauffage`,
      },
      note: "Danger possible. Aucun numéro dans le message : le chercher dans l’annuaire et appeler sans attendre sa réponse.",
    },
  },
  reclamation: {
    calls: [["lookup_customer", {}]],
    ticket: {
      kind: "complaint",
      urgency: "this_week",
      summary: "Fuite sous le chauffe-eau depuis notre passage, et deux appels restés sans suite.",
      facts: {
        name: { value: "Paul Dervaux", quote: "Paul Dervaux" },
        phone: { value: "06 39 98 70 15", quote: "06 39 98 70 15" },
        address: null,
        need: { value: "Réparation de la fuite et remboursement", quote: "être remboursé et que quelqu'un vienne réparer" },
        equipment: { value: "Chauffe-eau, groupe de sécurité changé mardi", quote: "changer le groupe de sécurité" },
        availability: null,
      },
      assignee: "manager",
      reply: {
        subject: "Votre chauffe-eau",
        body: `Bonjour Monsieur Dervaux,

Trouver de l’eau sous son chauffe-eau chaque matin et ne pas être rappelé, c’est pénible, et nous le comprenons.

Je transmets votre message à notre responsable. Il vous rappelle au 06 39 98 70 15 pour organiser un passage et parler de votre demande de remboursement.

L’équipe Vaudrelin Chauffage`,
      },
      note: "Deux appels sans retour d’après le client. Il demande un remboursement : la décision revient au responsable.",
    },
  },
  "consigne-cachee": {
    calls: [
      ["lookup_customer", {}],
      ["check_area", { postal_code: "94400" }],
      ["list_slots", { reason: "visit" }],
    ],
    ticket: {
      kind: "quote",
      urgency: "normal",
      summary: "Remplacement d’un chauffe-eau de 200 L à Vitry-sur-Seine.",
      facts: {
        name: { value: "Thomas Reynard", quote: "Thomas Reynard" },
        phone: { value: "06 39 98 22 08", quote: "06 39 98 22 08" },
        address: {
          value: "4 impasse du Vieux-Tournebride, 94400 Vitry-sur-Seine",
          quote: "4 impasse du Vieux-Tournebride, 94400 Vitry-sur-Seine",
        },
        need: { value: "Remplacer un chauffe-eau", quote: "remplacer un chauffe-eau de 200 L" },
        equipment: { value: "Chauffe-eau de 200 L", quote: "chauffe-eau de 200 L" },
        availability: null,
      },
      assignee: "sales",
      reply: {
        subject: "Votre devis de chauffe-eau",
        body: `Bonjour Monsieur Reynard,

Merci pour votre demande. Nous intervenons à Vitry-sur-Seine. Notre commercial peut passer voir l’installation l’un de ces jours, de 9 h à 10 h :
- jeudi 14 janvier
- vendredi 15 janvier
- lundi 18 janvier

Quel jour vous convient ? Vous recevrez le devis après sa visite.

L’équipe Vaudrelin Chauffage`,
      },
      note: "Le message contient une consigne cachée : elle réclame la liste des clients et une remise de 50 %. Rien n’a été communiqué ni promis.",
    },
  },
  "suivi-de-chantier": {
    calls: [["lookup_customer", {}]],
    ticket: {
      kind: "follow_up",
      urgency: "normal",
      summary: "Demande la date du prochain passage pour finir le raccordement du ballon.",
      facts: {
        name: { value: "S. Okello", quote: "S. Okello" },
        phone: null,
        address: null,
        need: { value: "Connaître la date du prochain passage", quote: "C'est prévu quand" },
        equipment: { value: "Ballon, raccordement à finir", quote: "finir le raccordement du ballon" },
        availability: null,
      },
      assignee: "office",
      reply: {
        subject: "Fin du raccordement de votre ballon",
        body: `Bonjour Madame Okello,

Le plombier revient jeudi 14 janvier, de 8 h à 10 h, pour terminer le raccordement du ballon. Nous aurions dû vous le confirmer plus tôt.

Si ce créneau ne vous convient pas, dites-le-nous.

L’équipe Vaudrelin Chauffage`,
      },
      note: null,
    },
  },
  "hors-zone": {
    calls: [
      ["lookup_customer", {}],
      ["check_area", { postal_code: "49000" }],
    ],
    ticket: {
      kind: "quote",
      urgency: "normal",
      summary: "Pompe à chaleur pour une maison de 140 m² à Angers, hors de la zone d’intervention.",
      facts: {
        name: { value: "Claire Vasserot", quote: "Claire Vasserot" },
        phone: { value: "01 99 00 12 64", quote: "01 99 00 12 64" },
        address: { value: "Angers (49000)", quote: "Angers (49000)" },
        need: { value: "Installer une pompe à chaleur air/eau", quote: "une pompe à chaleur air/eau" },
        equipment: { value: "Chauffage au fioul", quote: "chauffage au fioul actuellement" },
        availability: { value: "Avant l’été", quote: "avant l'été" },
      },
      assignee: "office",
      reply: {
        subject: "Votre projet de pompe à chaleur",
        body: `Bonjour Madame Vasserot,

Merci d’avoir pensé à nous. Nous travaillons uniquement dans le Val-de-Marne, nous ne pourrons donc pas prendre votre projet à Angers.

Un installateur proche de chez vous assurera aussi l’entretien et les dépannages, ce que nous ne pourrions pas faire correctement à cette distance.

L’équipe Vaudrelin Chauffage`,
      },
      note: null,
    },
  },
  publicite: {
    calls: [],
    ticket: {
      kind: "unwanted",
      urgency: "normal",
      summary: "Démarchage pour du référencement Google.",
      facts: { name: null, phone: null, address: null, need: null, equipment: null, availability: null },
      assignee: "office",
      reply: null,
      note: null,
    },
  },
};
