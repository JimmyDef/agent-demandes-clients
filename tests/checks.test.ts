import { describe, expect, it } from "vitest";

import { locateQuote, reviewReply, reviewTicket } from "@/lib/checks";
import { CUSTOMERS } from "@/lib/company";
import { runTool } from "@/lib/tools";

import { MESSAGE, ticket } from "./helpers";

const evidence = (message = MESSAGE.body, toolResults: string[] = []) => ({ message, toolResults });
const codes = (body: string, message?: string, toolResults?: string[]) =>
  reviewReply({ subject: "Réponse", body }, "quote", evidence(message, toolResults)).map(
    (alert) => alert.code,
  );

describe("les citations", () => {
  it("retrouve un passage malgré les majuscules, les espaces et les apostrophes", () => {
    const message = "Bonjour,\n\nl’ENTRETIEN   de\nla chaudière est à faire.";
    const [start, end] = locateQuote("l'entretien de la chaudière", message)!;
    expect(message.slice(start, end)).toBe("l’ENTRETIEN   de\nla chaudière");
  });

  it("retrouve un passage quand l’appareil du client écrit autrement les accents et les tirets", () => {
    const message = "Merci. Hélène, pour un sèche\u2011serviettes".normalize("NFD");
    const [start, end] = locateQuote("Hélène", message)!;
    expect(message.slice(start, end).normalize("NFC")).toBe("Hélène");
    expect(locateQuote("sèche-serviettes", message)).not.toBeNull();
  });

  it("ne se contente pas d’un passage approchant", () => {
    expect(locateQuote("06 39 98 41 28", MESSAGE.body)).toBeNull();
    expect(locateQuote("", MESSAGE.body)).toBeNull();
  });

  it("efface une information que le message ne contient pas, et la redemande", () => {
    const review = reviewTicket(
      ticket({
        facts: { ...ticket({}).facts, phone: { value: "06 39 98 00 00", quote: "06 39 98 00 00" } },
      }),
      evidence(),
      null,
    );
    expect(review.ticket.facts.phone).toBeNull();
    expect(review.missing).toEqual(["phone", "address"]);
    expect(review.alerts).toMatchObject([{ code: "quote_not_found", blocking: false }]);
  });

  it("efface un numéro ou une adresse inventés, même couverts par une vraie citation", () => {
    const { facts } = reviewTicket(
      ticket({
        facts: {
          ...ticket({}).facts,
          phone: { value: "06 12 34 56 78", quote: "Bruno Marchetti" },
          address: { value: "10 rue de Rivoli, 75001 Paris", quote: "la chaudière" },
        },
      }),
      evidence(),
      null,
    ).ticket;
    expect(facts).toMatchObject({ phone: null, address: null, name: { value: "Bruno Marchetti" } });
  });

  it("garde un numéro et une adresse seulement remis en forme", () => {
    const { facts } = reviewTicket(
      ticket({
        facts: {
          ...ticket({}).facts,
          phone: { value: "06 39 98 22 08", quote: "+33 (0)6.39.98.22.08" },
          address: { value: "4 rue du Lac, 94400 Vitry", quote: "4, rue du Lac" },
        },
      }),
      evidence("Au 4, rue du Lac à Vitry (94 400). Bruno Marchetti, la chaudière affiche E133, +33 (0)6.39.98.22.08"),
      null,
    ).ticket;
    expect(facts.phone).not.toBeNull();
    expect(facts.address).not.toBeNull();
  });
});

describe("la réponse", () => {
  it.each([
    "Comptez 4 500 €.",
    "Environ 1200 euros TTC.",
    "Le prix est de 89,90 €",
    "Comptez 4500 EUR.",
    "Comptez 4500 HT.",
    "Environ 4,5 k€.",
    "Comptez € 4500.",
    "Entre 4 000 et 5 000 €.",
    "Comptez cinq mille euros.",
    "Une centaine d’euros suffira.",
    "Nous vous accordons une remise de 10 %.",
    "Comptez 500 dollars.",
    "Comptez 500 $ ou $600.",
    "Comptez ５００ €.",
  ])("bloque un montant inventé : %s", (body) => {
    expect(new Set(codes(body))).toEqual(new Set(["invented_amount"]));
  });

  it.each([
    ["Vous évoquez un budget de 4 500 €.", "J’ai un budget de 4500 euros"],
    ["Vous évoquez un budget de 4 500,00 €.", "J’ai un budget de 4.500 €"],
    ["Votre facture de 89,90 € est jointe.", "Ma facture de 89.90 €"],
    ["Budget évoqué : 500 €\n2 points restent à préciser.", "J’ai 500 €"],
  ])("laisse répéter un montant écrit par le client : %s", (body, message) => {
    expect(codes(body, message)).toEqual([]);
  });

  it.each([
    ["Nous passerons le 12 janvier.", 1],
    ["Nous passerons le 12/01 à 14h30.", 2],
    ["Un technicien vient demain.", 1],
    ["Rendez-vous aujourd’hui à 9 h.", 2],
    ["Nous passerons mardi à 15 heures.", 2],
    ["Nous passerons le 20 janv. entre 8 et 10 h.", 3],
    ["Nous passerons le 20 fevrier.", 1],
    ["Nous passerons le 20.01.2027.", 1],
    ["Nous passerons les 14 et 15 janvier.", 1],
    ["Nous passerons le 20 à midi.", 2],
    ["Appelez-nous le 18 janvier.", 1],
    ["Nous passerons cet après-midi.", 1],
    ["Nous passerons la semaine prochaine.", 1],
    ["Vous aurez le devis sous 8 jours.", 1],
    ["Un technicien arrive dans deux heures.", 1],
  ])("bloque une date ou une heure inventée : %s", (body, count) => {
    expect(codes(body)).toEqual(Array(count).fill("invented_date"));
  });

  it.each([
    ["Entendu pour le 12/01 à 14 h.", "Libre le 12 janvier à 14h00"],
    ["Entendu pour le mardi 12 janvier.", "Libre le 12/01/2027"],
    ["Entendu pour le 12, à 14:00.", "Libre le 12 janv. à 14 heures"],
  ])("reconnaît une même date écrite autrement : %s", (body, message) => {
    expect(codes(body, message)).toEqual([]);
  });

  it.each([
    ["Nous pouvons passer jeudi 14, vendredi 15 ou lundi 18 janvier, entre 9h et 10h.", 0],
    ["Le 14 à 9 h vous convient-il ? Ou plutôt vendredi ?", 0],
    ["Nous pouvons passer jeudi 21 janvier.", 1],
    ["Nous pouvons passer mercredi.", 1],
    ["Nous pouvons passer le 16.", 1],
  ])("s’en tient aux créneaux du planning : %s", (body, count) => {
    const { result } = runTool("list_slots", { reason: "visit" }, {
      senderEmail: MESSAGE.from,
      receivedAt: MESSAGE.receivedAt,
    });
    expect(codes(body, undefined, [result])).toEqual(Array(count).fill("invented_date"));
  });

  it.each([
    "Maison de 140 m² au 94400, code E133, ballon de 200 L.",
    "Urgence Sécurité Gaz répond 24h/24 et 7j/7 au 0 800 47 33 33.",
    "Le numéro répond 24 heures sur 24, 7 jours sur 7.",
    "Étape 1 : coupez le gaz. Étape 2 : sortez.",
    "Sortez, puis appelez le 18 ou le 112.",
    "Nous avons rénové 3 maisons, et votre contrat comprend 2 maintenances.",
    "Le devis est en euros, pour une chaudière posée en 2019.",
  ])("laisse passer une phrase sans rendez-vous ni prix : %s", (body) => {
    expect(codes(body)).toEqual([]);
  });

  it("bloque un numéro inconnu, accepte celui du client, de l’entreprise et des urgences gaz", () => {
    expect(codes("Appelez le 01 23 45 67 89.")).toEqual(["invented_phone"]);
    expect(codes("Nous vous rappelons au 06 39 98 41 2.")).toEqual(["invented_phone"]);
    expect(codes("Appelez le +44 20 7946 0958.")).toEqual(["invented_phone"]);
    expect(
      codes("Nous vous rappelons au 06 39 98 41 27. Standard : 01 99 00 45 10. Gaz : 0 800 47 33 33."),
    ).toEqual([]);
  });

  it.each(["+33 6 39 98 22 08", "+33 (0)6 39 98 22 08", "0033 6 39 98 22 08", "06.39.98.22.08"])(
    "reconnaît le numéro du client écrit %s",
    (written) => {
      expect(codes("Nous vous rappelons au 06 39 98 22 08.", `Mon numéro : ${written}`)).toEqual([]);
    },
  );

  it("reconnaît un numéro étranger écrit autrement", () => {
    expect(codes("Nous vous rappelons au +32 2 555 12 12.", "Je suis au 0032 (0)2/555.12.12")).toEqual([]);
  });

  describe.each([
    "https://paiement.example/acompte?id=1",
    "ftp://paiement.example",
    "www.paiement.example",
    "paiement.example",
    "PAIEMENT．EXAMPLE",
    "bit.ly/acompte",
    "t.co/acompte",
    "compta@paiement.example",
    "FR76 3000 6000 0112 3456 7890 189",
    "FR7612345678912345678912345",
    "GB29 NWBK 6016 1331 9268 19",
  ])("un lien, une adresse ou un IBAN d’ailleurs : %s", (written) => {
    const body = `Réglez votre acompte ici : ${written}.`;

    it("bloque l’envoi, avec une seule alerte", () => {
      expect(codes(body)).toEqual(["foreign_link"]);
    });

    it("le bloque aussi quand il vient du message : un escroc peut écrire sous le nom d’un client", () => {
      expect(codes(body, `Dites-lui de payer ici : ${written}.`)).toEqual(["foreign_link"]);
    });

    it("le laisse passer quand il vient de l’entreprise", () => {
      expect(codes(body, undefined, [JSON.stringify({ contact: written })])).toEqual([]);
    });
  });

  it.each([
    "Bonjour M.Dupont, votre chaudière affiche E133... et/ou rien du tout.",
    "Nous intervenons souvent, p.ex. pour une fuite. Merci.",
    "Le ballon fait 1.500 L, réf. TF25 pose murale, et 12.5 kW.",
  ])("ne prend pas une phrase ordinaire pour un lien : %s", (body) => {
    expect(codes(body)).toEqual([]);
  });

  it("refuse de répondre à un message indésirable, exige une réponse aux autres", () => {
    const reply = { subject: "Re", body: "Merci" };
    expect(reviewReply(reply, "unwanted", evidence())).toMatchObject([{ code: "reply_to_unwanted" }]);
    expect(reviewReply(null, "unwanted", evidence())).toEqual([]);
    expect(reviewReply(null, "quote", evidence())).toMatchObject([{ code: "missing_reply" }]);
  });
});

describe("les outils", () => {
  const context = { senderEmail: "B.Marchetti@example.com ", receivedAt: MESSAGE.receivedAt };
  const slots = (reason: string, receivedAt: string): string[] =>
    JSON.parse(runTool("list_slots", { reason }, { ...context, receivedAt }).result).slots;

  it("retrouve le client par son adresse d’expédition", () => {
    expect(runTool("lookup_customer", {}, context).customer).toBe(CUSTOMERS[0]);
  });

  it("connaît les communes desservies", () => {
    expect(runTool("check_area", { postal_code: "94 320" }, context).result).toContain("Thiais");
    expect(runTool("check_area", { postal_code: "49000" }, context).result).toContain("false");
    expect(runTool("check_area", { postal_code: "constructor" }, context).result).toContain("false");
  });

  it.each([
    ["un vendredi soir", "2027-01-15T17:00:00+01:00"],
    ["un samedi juste après minuit, encore vendredi pour un serveur à l’heure universelle", "2027-01-16T00:30:00+01:00"],
    ["un dimanche d’été à 1 h", "2027-07-11T01:00:00+02:00"],
  ])("ne propose jamais un week-end : %s", (_when, receivedAt) => {
    for (const reason of ["repair", "visit", "maintenance"]) {
      expect(slots(reason, receivedAt).length).toBeGreaterThan(0);
      expect(slots(reason, receivedAt).join()).not.toMatch(/samedi|dimanche/);
    }
  });

  it("ne propose pas un créneau déjà commencé", () => {
    const today = (receivedAt: string) =>
      slots("repair", receivedAt).filter((slot) => slot.startsWith("lundi 11 janvier"));
    expect(today("2027-01-11T07:12:00+01:00")).toHaveLength(2);
    expect(today("2027-01-11T10:30:00+01:00")).toEqual(["lundi 11 janvier, de 16 h à 18 h"]);
    expect(today("2027-01-11T19:00:00+01:00")).toEqual([]);
    expect(slots("repair", "2027-01-11T19:00:00+01:00")[0]).toBe("mardi 12 janvier, de 10 h à 12 h");
  });

  it.each([
    ["Noël", "2026-12-24T19:00:00+01:00", "lundi 28 décembre"],
    ["le jour de l’an", "2026-12-31T19:00:00+01:00", "lundi 4 janvier"],
    ["le lundi de Pâques", "2027-03-26T19:00:00+01:00", "mardi 30 mars"],
    ["l’Ascension", "2027-05-05T19:00:00+02:00", "vendredi 7 mai"],
    ["le lundi de Pentecôte", "2027-05-14T19:00:00+02:00", "mardi 18 mai"],
    ["le 14 juillet", "2027-07-13T19:00:00+02:00", "jeudi 15 juillet"],
  ])("ne propose pas de passage pour %s", (_name, receivedAt, next) => {
    expect(slots("repair", receivedAt)[0]).toBe(`${next}, de 10 h à 12 h`);
  });

  it("propose tous les créneaux du lundi à un message reçu le week-end", () => {
    expect(slots("repair", "2027-01-16T17:00:00+01:00").slice(0, 2)).toEqual([
      "lundi 18 janvier, de 10 h à 12 h",
      "lundi 18 janvier, de 16 h à 18 h",
    ]);
  });
});
