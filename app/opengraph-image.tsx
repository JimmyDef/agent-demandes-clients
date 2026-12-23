import { ImageResponse } from "next/og";

export const alt =
  "Le message d’un client, surligné là où l’agent a trouvé ses informations, à côté de la fiche qu’il a préparée";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#14282a";
const SOFT = "#51666a";

/** Un mot par élément : c'est la seule façon d'obtenir des retours à la ligne naturels dans cette image. */
function words(text: string, marked = false) {
  return text.split(" ").map((word, index) => (
    <span
      key={text + index}
      style={{
        display: "flex",
        padding: "1px 4px",
        margin: "3px 0",
        background: marked ? "#ffe968" : "transparent",
      }}
    >
      {word}
    </span>
  ));
}

function row(label: string, value: string, missing = false) {
  return (
    <div
      key={label}
      style={{
        display: "flex",
        alignItems: "center",
        padding: "13px 0",
        borderBottom: "1px solid #ccd6d3",
      }}
    >
      <span style={{ width: 118, fontSize: 19, color: SOFT }}>{label}</span>
      <span
        style={
          missing
            ? { color: "#a8330a", border: "2px dashed #a8330a", padding: "0 10px" }
            : { color: INK }
        }
      >
        {value}
      </span>
    </div>
  );
}

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: 48,
          background: "#e9eeec",
          color: INK,
          fontSize: 23,
        }}
      >
        <div style={{ display: "flex", fontSize: 43, fontWeight: 700, letterSpacing: -1 }}>
          L’agent prépare la réponse. C’est vous qui l’envoyez.
        </div>
        <div style={{ display: "flex", marginTop: 34, gap: 28, flex: 1 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              padding: "26px 30px",
              background: "#fff",
            }}
          >
            <div style={{ display: "flex", fontSize: 19, color: SOFT }}>
              Nadia Kessler, lundi 11 janvier, 08:40
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", marginTop: 20, fontSize: 27 }}>
              {words("On vient d’acheter un appartement et la salle de bain est à refaire entièrement :")}
              {words("baignoire à remplacer par une douche, carrelage, meuble vasque.", true)}
              {words("Vous pouvez me dire combien ça coûte à peu près ? Merci d’avance")}
              {words("Nadia Kessler", true)}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", width: 420, background: "#fff" }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                padding: "20px 28px",
                background: "#0d5650",
                color: "#fff",
              }}
            >
              <span style={{ fontSize: 33, fontWeight: 700 }}>Devis</span>
              <span style={{ fontSize: 21 }}>Sans urgence. Pour : commercial.</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", padding: "8px 28px" }}>
              {row("Nom", "Nadia Kessler")}
              {row("Demande", "Salle de bains à refaire")}
              {row("Téléphone", "à demander", true)}
              {row("Adresse", "à demander", true)}
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
