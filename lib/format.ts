const RECEIVED = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** « lundi 11 janvier 2027 à 08:40 », à l'heure de l'entreprise. */
export const formatReceived = (receivedAt: string) => RECEIVED.format(new Date(receivedAt));
