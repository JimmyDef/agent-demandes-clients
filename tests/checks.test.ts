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
});

describe("la réponse", () => {
  it.each([
    "Comptez 4 500 €.",
    "Environ 1200 euros TTC.",
    "Le prix est de 89,90 €",
  ])("bloque un montant inventé : %s", (body) => {
    expect(codes(body)).toEqual(["invented_amount"]);
  });

  it("laisse répéter un montant écrit par le client", () => {
    expect(codes("Vous évoquez un budget de 4 500 €.", "J’ai un budget de 4500 euros")).toEqual([]);
  });

  it.each([
    ["Nous passerons le 12 janvier.", 1],
    ["Nous passerons le 12/01 à 14h30.", 2],
    ["Un technicien vient demain.", 1],
    ["Rendez-vous aujourd’hui à 9 h.", 2],
  ])("bloque une date ou une heure inventée : %s", (body, count) => {
    expect(codes(body)).toEqual(Array(count).fill("invented_date"));
  });

  it("reconnaît une même date écrite autrement", () => {
    expect(codes("Entendu pour le 12/01 à 14 h.", "Libre le 12 janvier à 14h00")).toEqual([]);
  });

  it("ne prend pas un code postal, une surface ou un code panne pour une date", () => {
    expect(codes("Maison de 140 m² au 94400, code E133, ballon de 200 L.")).toEqual([]);
  });

  it("bloque un numéro inconnu, accepte celui du client, de l’entreprise et des urgences gaz", () => {
    expect(codes("Appelez le 01 23 45 67 89.")).toEqual(["invented_phone"]);
    expect(
      codes("Nous vous rappelons au 06 39 98 41 27. Standard : 01 99 00 45 10. Gaz : 0 800 47 33 33."),
    ).toEqual([]);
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

  it("retrouve le client par son adresse d’expédition", () => {
    expect(runTool("lookup_customer", {}, context).customer).toBe(CUSTOMERS[0]);
  });

  it("connaît les communes desservies", () => {
    expect(runTool("check_area", { postal_code: "94 320" }, context).result).toContain("Thiais");
    expect(runTool("check_area", { postal_code: "49000" }, context).result).toContain("false");
  });

  it("ne propose jamais un week-end", () => {
    const friday = { ...context, receivedAt: "2027-01-15T17:00:00+01:00" };
    for (const reason of ["repair", "visit", "maintenance"]) {
      const { slots } = JSON.parse(runTool("list_slots", { reason }, friday).result);
      expect(slots.length).toBeGreaterThan(0);
      expect(slots.join()).not.toMatch(/samedi|dimanche/);
    }
  });
});
