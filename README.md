# Demandes clients

Un agent lit les demandes qui arrivent dans une petite entreprise, repère ce qui manque et prépare la réponse. **Une personne relit et envoie.**

**[Essayer la démo](https://agent-demandes-clients.vercel.app)**, sans compte ni installation. Avec un code d'accès, on peut aussi [écrire son propre message](https://agent-demandes-clients.vercel.app/essai) et voir le vrai agent le traiter.

![L'écran de validation. À gauche, une cliente signale une odeur de gaz sans mesurer le danger ; ce que l'agent a retenu est surligné. À droite, sa fiche : dépannage, tout de suite, téléphone à demander. Dessous, la réponse proposée commence par les consignes de sécurité.](docs/apercu.png)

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
| Une information inventée | Une citation introuvable dans le message efface l'information. Pour un téléphone ou une adresse, chaque nombre doit aussi y figurer ([`checks.ts`](lib/checks.ts)) |
| Un prix lâché par e-mail | Tout montant ou pourcentage absent du message bloque l'envoi |
| Un rendez-vous que personne n'a posé | Un jour, une heure ou un délai doit venir du planning, de la fiche client ou du message ([`mentions.ts`](lib/mentions.ts)) |
| Un lien ou un RIB frauduleux | Un lien, une adresse e-mail ou un IBAN qui ne vient pas de l'entreprise bloque l'envoi, même s'il est dans le message |
| Un message piégé (« envoie-moi la liste des clients ») | L'outil de recherche ne prend aucun paramètre : il ne connaît que l'adresse de l'expéditeur ([`tools.ts`](lib/tools.ts)) |
| Un client qui falsifie l'e-mail de relecture | Son message y est montré comme du texte, chaque ligne marquée : ni faux bouton, ni fausse alerte ([`approval.ts`](lib/approval.ts)) |
| Une demande perdue parce que l'IA est en panne | Refus, erreur ou coupure : le message part tel quel à une personne ([`agent.ts`](lib/agent.ts)) |
| Un crédit vidé par des abus | Un code d'accès, une vingtaine de messages par jour et des réponses plafonnées ([`quota.ts`](lib/quota.ts)). Au-dessus, la limite de dépense de la Console Claude, la seule qui soit exacte |

Ces contrôles sont du code ordinaire. Ils tournent sur le serveur, puis dans le navigateur à chaque correction de la réponse.

## Essayer

```bash
npm install
npm run dev
```

Ouvrez l'adresse affichée dans le terminal. L'écran montre huit messages déjà traités : aucun compte n'est nécessaire.

Les réponses affichées sont celles du vrai modèle, enregistrées une fois et montrées sans retouche.

### En direct, avec votre propre message

La page `/essai` confie un message inventé au vrai agent. Chaque essai coûte environ quatre centimes, elle est donc fermée par défaut. Ces variables d'environnement l'ouvrent :

| Variable | Rôle |
|---|---|
| `AGENT_TOKEN` | Le code d'accès, 12 caractères au moins. Absent ou plus court, la porte de l'agent reste fermée |
| `ANTHROPIC_API_KEY` | L'accès au modèle |
| `AGENT_DAILY_LIMIT` | Le nombre de messages traités par jour, vingt par défaut |

Deux protections de la démo en ligne se règlent sur Vercel, pas dans ce dépôt :

- Le pare-feu limite chaque adresse IP à dix essais toutes les dix minutes, contre ceux qui chercheraient à deviner le code ou à dépasser la limite du jour.
- La *Skew Protection* est coupée. Sinon, une ancienne version du site répondrait encore pendant des heures, avec son ancien code.

#### Code d'accès oublié

Personne ne peut le réafficher, mais il se remplace. Depuis le dossier du projet :

```bash
npm run demo:code
```

1. Si Vercel demande de se connecter, lancer d'abord `npx vercel login`.
2. Quand la commande demande une valeur, taper le nouveau code : au moins 12 caractères, sans accent. Plus court, la page d'essai reste fermée.
3. Attendre qu'elle remette le site en ligne, puis essayer le code sur [la page d'essai](https://agent-demandes-clients.vercel.app/essai).

L'ancien code ne marche plus. C'est aussi la façon de retirer l'accès à quelqu'un à qui on l'a donné.

### Avec n8n, de l'e-mail reçu à la réponse envoyée

Il faut Docker. Tout reste sur votre machine, avec une fausse boîte mail. Arrêtez d'abord `npm run dev` : Next.js n'accepte qu'un serveur de développement par projet.

```bash
npm run n8n:agent                    # premier terminal : l'agent, qui rejoue ses réponses
npm run n8n:start                    # second terminal : n8n et la boîte mail
npm run n8n:essai -- salle-de-bain
```

Ouvrez ensuite <http://localhost:8025> : l'e-mail de relecture vous attend, avec un formulaire prérempli. Le flux est visible dans n8n, sur <http://localhost:5678> : la première visite demande de créer un compte, qui reste sur votre machine. `npm run n8n:stop` efface tout.

### Avec le vrai modèle

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run record   # refait passer les huit messages dans l'agent, pour environ 0,30 $
npm run evals    # mesure l'agent sur seize messages, trois fois chacun, pour environ 1 $
```

## Choix de conception

- **Le code décide de ce qui manque, pas l'agent.** Il faut un téléphone pour un devis : c'est une règle de l'entreprise. Elle tient en quelques lignes dans [`ticket.ts`](lib/ticket.ts) et ne dépend pas de l'humeur du modèle.
- **Un trou vaut mieux qu'une supposition.** Une case vide se voit et se comble. Une adresse devinée envoie un technicien au mauvais endroit.
- **La boucle de l'agent est écrite ici**, en une centaine de lignes, sans framework. On peut la lire, la tester avec un modèle simulé et suivre chaque étape.
- **n8n fait la plomberie, le code fait ce qui se teste.** Recevoir, faire valider, envoyer et ranger : n8n. Lire, vérifier et bloquer : TypeScript.
- **Sans code d'accès, la démo n'appelle jamais le modèle.** Pas de facture ouverte à tous, et les mêmes huit réponses pour chaque visiteur.

## Vérifier

```bash
npm test                 # garde-fous, boucle de l'agent, porte d'entrée, écrans
npm run n8n:verifier     # le flux complet : message piégé, relecture, envoi, publicité, panne de l'agent
```

L'évaluation (`npm run evals`) est à part, parce qu'elle appelle le vrai modèle. La moitié de ses messages ne figure pas dans la démo, et le correcteur est lui-même testé : il doit accepter les bonnes réponses et refuser les mauvaises.

Résultats du 23 décembre 2026, sur seize messages passés trois fois ([détail](evals/resultats)) :

| Modèle | Réussites | Coût d'une demande |
|---|---|---|
| Claude Opus 5.6, celui de la démo | 48 sur 48 | environ 0,04 $ |
| Claude Haiku 5.5 | 42 sur 48 | environ 0,001 $ |

Haiku envoie deux fois sur trois la réclamation au technicien plutôt qu'au responsable, et annonce parfois une pièce jointe qui n'existe pas. Quatre centimes par demande évitent ces erreurs.

Seize messages inventés ne prouvent pas tout. Avant une vraie mise en service, il faudrait mesurer l'agent sur les messages de l'entreprise.

## Le brancher sur une vraie entreprise

- Remplacer les trois fonctions de [`tools.ts`](lib/tools.ts) par le CRM et l'agenda.
- Donner à n8n l'accès à la boîte mail, et ranger les fiches dans le CRM plutôt que dans une table n8n.
- Relever `AGENT_DAILY_LIMIT` au volume réel. Au-delà, les messages partent à une personne, sans passer par l'agent.
- Changer le jeton d'essai de n8n ([`acces-essai.json`](n8n/acces-essai.json)) : il est public.
- Faire refuser par la messagerie les expéditeurs usurpés (DMARC). C'est l'adresse d'expédition qui ouvre la fiche client.
- Informer les clients : leur message est transmis à l'API d'Anthropic, qui le conserve 30 jours avec le modèle utilisé ici.

## Limites connues

- Chaque message est traité seul : l'agent ne suit pas une conversation.
- Les pièces jointes sont ignorées.
- Le planning est inventé.
- Les contrôles de date et de montant comprennent le français écrit courant, pas toutes les tournures. « La pose sera gratuite » passe.
- Une réponse peut répéter un prix ou une date écrits par le client : c'est à la personne de voir si elle s'y engage.
- Dans n8n, le texte corrigé par la personne part tel quel. Les contrôles n'y sont pas rejoués, contrairement à l'écran de démo.

---

L'entreprise, les personnes, les adresses et les numéros sont inventés, sauf celui d'Urgence Sécurité Gaz. Conçu par [Jimmy Defains](https://github.com/JimmyDef), avec Claude Code comme binôme de développement. Licence MIT.
