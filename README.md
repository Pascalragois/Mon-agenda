# Mon Agenda — rendez-vous, alertes, contrats

Application mobile Expo (SDK 58, Expo Router, TypeScript) : le rappel de tout ce qu'on a à faire,
avec le document qui va avec. Exemple : un élève scanne la consigne d'un devoir, l'app crée l'alerte
« à rendre le 18 » avec un rappel 2 jours avant, le document reste attaché et l'ensemble peut être
ajouté à l'agenda du téléphone.

- **Agenda** : vue unique, jour par jour, des rendez-vous, alertes / devoirs / invitations et dates
  limites de résiliation ; un trombone signale les documents joints.
- **Alertes** : une échéance + un rappel (à l'heure, 1 h avant, la veille, 2 jours, 1 semaine).
- **Agenda du téléphone** : export de l'alerte, du rendez-vous ou de la date de résiliation, avec la liste
  des documents et un lien qui rouvre la fiche (et ses documents) dans l'app.
- **Espaces Perso et Pro séparés** : un sélecteur dans l'en-tête bascule toute l'app (accueil, agenda,
  alertes, contrats, budget, catégories, lecture automatique). Chaque fiche appartient à un seul espace ;
  rien ne se mélange. Domaines propres au Pro : Clients & prospects, Projets & tâches, Événements pro,
  RH & administratif, Déplacements, Fournisseurs & matériel. Les notifications et les événements
  exportés vers l'agenda du téléphone sont préfixés 💼 / « [Pro] ».
- **Nomenclature personnalisable** : en plus des catégories proposées (dont École & études),
  l'utilisateur crée ses domaines et catégories depuis n'importe quelle fiche ou depuis Profil › Mes catégories ;
  elles sont transmises à la lecture automatique pour le classement.

Fonctions détaillées :

- **Rendez-vous** : date/heure, durée, lieu, contact, notes, rappel (15 min, 30 min, 1 h, la veille).
- **Alertes** : échéances et tâches avec priorité, notification à l'heure prévue, marquage « terminée ».
- **Contrats** : partenaire, référence, montant et périodicité, dates de début/fin, préavis, reconduction tacite.
  L'app calcule la date limite de résiliation et envoie un rappel 7 jours avant.
- **Accueil** : RDV du jour, alertes en retard, contrats à revoir (< 60 jours) et budget annuel des contrats.

- **Scanner** (photo, image, PDF ou texte copié) : Claude lit le document, le classe dans la nomenclature
  et pré-remplit l'alerte, l'invitation ou le contrat (dates, opérateur, montant, préavis, date limite de résiliation).
- **Nomenclature** `DOMAINE-CATÉGORIE` (`EVT-MAR`, `TEL-MOB`, `ASS-AUTO`, `ENE-ELE`…) : `src/lib/nomenclature.ts`.
  Les catégories `comparable: true` peuvent recevoir des offres concurrentes.
- **Offres concurrentes / leads** : sur un contrat comparable, l'utilisateur active « Recevoir des offres »
  après un consentement explicite ; le lead est envoyé au serveur et retiré dès que l'option est désactivée.
- **Invités du même événement** : option « Voir qui d'autre y va », réciproque. Seule une empreinte
  (hachage date + organisateurs) et le pseudo sont envoyés au serveur.
- **Calendrier du téléphone** : ajout de la date limite de résiliation ou de l'événement.

Les données personnelles restent sur le téléphone (AsyncStorage) ; seuls les leads consentis et les participations partagées vont sur le serveur.

## Lancer

```bash
npm install
npx expo start          # puis scanner le QR code avec Expo Go
npx expo start --web    # version navigateur (sans notifications)
```

## Serveur (routes `src/app/api`)

| Route | Rôle |
|---|---|
| `POST /api/analyser` | Lecture d'un document par Claude (sortie JSON structurée) |
| `GET /api/offres?categorie=TEL-MOB` | Offres partenaires (catalogue de démo dans `src/server/offres.ts`) |
| `POST /api/leads`, `DELETE /api/leads` | Enregistrement d'un lead consenti / retrait du consentement |
| `POST /api/evenements/participation` | Partage de participation et liste des autres invités |
| `GET /api/admin/leads?espace=pro&categorie=FOU&avant=2027-07-01&format=csv` | Export des leads (en-tête `Authorization: Bearer $ADMIN_TOKEN`) |

Variables d'environnement du serveur (fichier `.env.local`, jamais dans l'app) :

```bash
ANTHROPIC_API_KEY=...        # clé API Claude (console.anthropic.com)
ADMIN_TOKEN=...              # 16 caractères minimum, protège l'export des leads
DATA_DIR=.donnees-serveur    # stockage JSON de développement
```

En production : déployer avec EAS Hosting (`npx eas-cli@latest deploy`), renseigner l'URL dans
`app.json` (`expo-router` → `origin`) ou `EXPO_PUBLIC_API_URL`, et remplacer `src/server/stockage.ts`
par une vraie base de données (le stockage fichier ne persiste pas en serverless).

## Avant de vendre des leads (RGPD)

- Consentement libre, spécifique et séparé (déjà en place : texte versionné, horodaté, retirable).
  Le texte doit nommer les catégories de partenaires ; changer `VERSION_CONSENTEMENT` à chaque modification.
- Les leads Pro (contrats de l'espace Pro) portent la raison sociale et les coordonnées pro du Profil ;
  le consentement est en version `2026-12-v2` : les utilisateurs déjà inscrits le redonnent.
- Prospection par e-mail/SMS : consentement préalable obligatoire (art. L34-5 CPCE) ; téléphone : Bloctel.
- Politique de confidentialité, registre des traitements, contrats avec les acheteurs de leads
  (finalité, durée de conservation, interdiction de revente).
- Le courtage en assurance/crédit (`ASS-*`, `BAN-*`) peut relever de l'intermédiation réglementée (ORIAS) :
  à faire valider par un juriste.

## Structure

```
src/app/(tabs)/        onglets : index (accueil), rendez-vous, alertes, contrats
src/app/*/[id].tsx     formulaires (id = "nouveau" pour créer)
src/lib/store.tsx      état + persistance + replanification des rappels
src/lib/notifications.ts
src/lib/contrats.ts    statut, date limite de résiliation, coût annuel
src/app/capture.tsx    scanner un document
src/app/api/           routes serveur (analyse, leads, offres, événements, admin)
src/server/            logique serveur (extraction Claude, stockage, leads)
src/lib/nomenclature.ts catégories
src/components/        composants d'interface, sélecteur de date
```

## Vérifier

```bash
npm run typecheck
npx eslint .
```
