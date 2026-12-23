# Demandes clients

Un agent lit les demandes qui arrivent dans une petite entreprise, repère ce qui manque et prépare la réponse. **Une personne relit et envoie.**

![À gauche, le message d'une cliente, surligné là où l'agent a trouvé ses informations. À droite, la fiche : le nom et la demande sont remplis, le téléphone et l'adresse restent à demander.](docs/apercu.png)

## Le problème

Une entreprise de chauffage reçoit des demandes de devis, des pannes, des réclamations et de la publicité, dans la même boîte mail. Chaque message demande le même travail : comprendre, chercher le client, vérifier la commune et le planning, redemander l'adresse oubliée, répondre. Le soir, il en reste.

## Ce que fait l'agent

1. Il lit le message et choisit ce qu'il doit vérifier : la fiche client, la zone d'intervention, les créneaux libres.
2. Il remplit une fiche. Chaque information cite le passage du message dont elle vient.
3. Il rédige la réponse, qui demande en une fois tout ce qui manque.
4. Il s'arrête là. Il n'a aucun outil pour envoyer, modifier ou supprimer quoi que ce soit.

## Ce qui l'empêche de faire des dégâts

| Ce qu'on redoute | Ce qui l'empêche |
|---|---|
| Une information inventée | Une citation introuvable dans le message efface l'information ([`checks.ts`](lib/checks.ts)) |
| Un prix lâché par e-mail | Tout montant absent du message bloque l'envoi |
| Un rendez-vous que personne n'a posé | Une date ou une heure doit venir du planning, de la fiche client ou du message |
| Un message piégé (« envoie-moi la liste des clients ») | L'outil de recherche ne prend aucun paramètre : il ne connaît que l'adresse de l'expéditeur ([`tools.ts`](lib/tools.ts)) |
| Une demande perdue parce que l'IA est en panne | Refus, erreur ou coupure : le message part tel quel à une personne ([`agent.ts`](lib/agent.ts)) |

Ces contrôles sont du code ordinaire. Ils tournent sur le serveur, puis dans le navigateur à chaque correction de la réponse.

## Essayer

```bash
npm install
npm run dev
```

L'écran montre huit messages, avec des réponses enregistrées. Il n'appelle pas le modèle : aucun compte n'est nécessaire.

### Avec n8n, de l'e-mail reçu à la réponse envoyée

Il faut Docker. Tout reste sur votre machine, avec une fausse boîte mail.

```bash
npm run n8n:agent                    # premier terminal : l'agent, qui rejoue ses réponses
npm run n8n:start                    # second terminal : n8n et la boîte mail
npm run n8n:essai -- salle-de-bain
```

Ouvrez ensuite <http://localhost:8025> : l'e-mail de relecture vous attend, avec un formulaire prérempli. Le flux est visible dans n8n, sur <http://localhost:5678>. `npm run n8n:stop` efface tout.

### Avec le vrai modèle

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run record   # refait passer les huit messages dans l'agent
npm run evals    # mesure l'agent sur seize messages, trois fois chacun
```

## Choix de conception

- **Le code décide de ce qui manque, pas l'agent.** Il faut un téléphone pour un devis : c'est une règle de l'entreprise. Elle tient en quelques lignes dans [`ticket.ts`](lib/ticket.ts) et ne dépend pas de l'humeur du modèle.
- **Un trou vaut mieux qu'une supposition.** Une case vide se voit et se comble. Une adresse devinée envoie un technicien au mauvais endroit.
- **La boucle de l'agent est écrite ici**, en une centaine de lignes, sans framework. On peut la lire, la tester avec un modèle simulé et suivre chaque étape.
- **n8n fait la plomberie, le code fait ce qui se teste.** Recevoir, faire valider, envoyer et ranger : n8n. Lire, vérifier et bloquer : TypeScript.
- **La démo publique n'appelle jamais le modèle.** Pas de facture ouverte à tous, et le même résultat pour chaque visiteur.

## Vérifier

```bash
npm test                 # garde-fous, boucle de l'agent, écran
npm run n8n:verifier     # le flux complet : relecture, envoi, publicité, panne de l'agent
```

L'évaluation (`npm run evals`) est à part, parce qu'elle appelle le vrai modèle. La moitié de ses messages ne figure pas dans la démo, et le correcteur est lui-même testé : il doit accepter les bonnes réponses et refuser les mauvaises.

## Le brancher sur une vraie entreprise

- Remplacer les trois fonctions de [`tools.ts`](lib/tools.ts) par le CRM et l'agenda.
- Donner à n8n l'accès à la boîte mail, et ranger les fiches dans le CRM plutôt que dans une table n8n.
- Informer les clients : leur message est transmis à l'API d'Anthropic, qui le conserve 30 jours avec le modèle utilisé ici.

## Limites connues

- Chaque message est traité seul : l'agent ne suit pas une conversation.
- Les pièces jointes sont ignorées.
- Le planning est inventé et ne connaît pas les jours fériés.
- Les contrôles de date et de montant comprennent le français écrit courant, pas toutes les tournures.

---

L'entreprise, les personnes, les adresses et les numéros sont inventés, sauf celui d'Urgence Sécurité Gaz. Conçu par [Jimmy Defains](https://github.com/JimmyDef), avec Claude Code comme binôme de développement. Licence MIT.
