import Link from "next/link";

import { Shell } from "@/components/Shell";
import { EXAMPLES } from "@/lib/messages";
import { RECORDINGS } from "@/lib/recordings";

const DAY = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

export default function Home() {
  return (
    <Shell>
      <div className="max-w-2xl py-4 sm:py-10">
        <h1 className="text-3xl font-semibold leading-tight text-balance sm:text-5xl sm:leading-[1.1]">
          L’agent prépare la réponse. <span className="mark">C’est vous qui l’envoyez.</span>
        </h1>
        <div className="mt-8 space-y-5 text-lg leading-relaxed">
          <p>
            Huit clients ont écrit à une entreprise de chauffage. L’agent a lu chaque message,
            cherché dans la fiche client, la zone et le planning, puis préparé une fiche et une
            réponse. Ce qu’il a retenu est surligné. Ce qui manque reste un trou, bien visible.
          </p>
          <p>
            Il ne peut rien envoyer. Et s’il écrit un prix, une date ou un numéro qui ne vient de
            nulle part, l’envoi se bloque. Pour le voir, ajoutez « 500 € » dans une réponse.
          </p>
        </div>
        <Link
          href={`/demandes/${EXAMPLES[0].id}`}
          className="mt-9 inline-block rounded-sm bg-petrol px-5 py-3 font-semibold text-white hover:bg-petrol-deep"
        >
          Ouvrir le premier message
        </Link>
        <Link
          href="/essai"
          className="mt-3 block w-fit py-3 font-semibold text-petrol underline-offset-4 hover:underline sm:mt-9 sm:ml-6 sm:inline-block"
        >
          Essayer avec votre message
        </Link>
        <p className="mt-10 border-t border-line pt-5 text-sm text-soft">
          {RECORDINGS.source === "model"
            ? `Réponses enregistrées le ${DAY.format(new Date(RECORDINGS.recordedAt))} et montrées sans retouche.`
            : "Réponses d’exemple, écrites à la main en attendant l’enregistrement du vrai modèle."}{" "}
          Personnes, adresses et numéros sont inventés.
        </p>
      </div>
    </Shell>
  );
}
