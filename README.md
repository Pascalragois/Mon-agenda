# Mon Agenda — rendez-vous, alertes, contrats

> Pour installer et essayer l'application depuis un ordinateur : voir [INSTALLATION.md](INSTALLATION.md).

Application mobile Expo (SDK 58, Expo Router, TypeScript) : le rappel de tout ce qu'on a à faire,
avec le document qui va avec. Exemple : un élève scanne la consigne d'un devoir, l'app crée l'alerte
« à rendre le 18 » avec un rappel 2 jours avant, le document reste attaché et l'ensemble peut être
ajouté à l'agenda du téléphone.

- **Agenda** : vue unique, jour par jour, des rendez-vous, alertes / devoirs / invitations et dates
  limites de résiliation ; un trombone signale les documents joints.
- **Alertes** : une échéance + un rappel (à l'heure, 1 h avant, la veille, 2 jours, 1 semaine).
- **Agenda du téléphone** : export de l'alerte, du rendez-vous ou de la date de résiliation, avec la liste
  des documents et un lien qui rouvre la fiche (et ses documents) dans l'app.
- **Création du compte** : « Je suis un particulier », « Je suis une entreprise » ou « Je souhaite gérer les deux ».
  Particulier = espace Perso seul, entreprise = espace Pro seul, les deux = sélecteur Perso / Pro. Modifiable dans Profil.
  (Le compte est local au téléphone : pas encore d'identifiant ni de synchronisation entre appareils.)
- **Accueil épuré** : une barre « Collez ou tapez un texte » avec le bouton Coller, et trois boutons Scanner,
  Photos, Fichiers. Le document est lu aussitôt ; l'écran « Document lu » résume ce qui a été compris
  (fournisseur reconnu, échéance, date limite de résiliation, date du rappel) et enregistre l'alerte en un geste.
- **Lecteur automatique** (`src/lib/lecteur.ts`, `src/lib/fournisseurs.ts`) : reconnaît le fournisseur (Free, Orange,
  SFR, Bouygues, EDF, Engie, AXA, MAIF…), le type de contrat, les dates de début / d'échéance / de reconduction,
  l'engagement, le préavis, le montant et la référence ; applique les règles par défaut (télécom 10 jours,
  assurance 2 mois et loi Hamon, énergie sans préavis…), calcule la prochaine échéance si la date est passée
  et signale tout ce qui est déduit. Les photos et PDF sont lus par Claude ; un texte est lu par ces règles
  quand Claude n'est pas configuré ou hors connexion.
- **Offres par domaine** : l'utilisateur coche les domaines pour lesquels il accepte des offres (Assurances,
  Télécom, Énergie, Banque…). Le texte d'accord nomme ces domaines ; le serveur refuse un lead hors domaine accepté.
  Écran « Offres pour vous » rangé par domaine ; retirer un domaine supprime les données correspondantes.
- **Équipe Pro** (Profil › Équipe Pro) : créer une équipe ou la rejoindre avec un code d'invitation (8 caractères).
  Les fiches Pro (rendez-vous, alertes, contrats) sont partagées par défaut : les collègues les voient, les modifient,
  reçoivent les rappels ; « Partagé par Alice » dans l'agenda. Synchronisation au démarrage, au retour dans l'app,
  toutes les minutes et à chaque modification ; la modification la plus récente l'emporte, les suppressions sont propagées.
  L'espace Perso n'est jamais partagé ; l'accord d'offres reste personnel ; les photos/PDF restent sur le téléphone
  de leur auteur (seuls les textes sont partagés). Quitter l'équipe retire les fiches des collègues de l'appareil.
- **Contrôles obligatoires** (domaine « Contrôles & vérifications », Perso et Pro) : contrôle technique voiture /
  utilitaire (2 ans) et poids lourd (1 an), pollution, chronotachygraphe, extincteurs (1 an), VGP des appareils de
  levage (6 mois), installations électriques, sécurité incendie, portes automatiques, chaudière. Le lecteur reconnaît
  le procès-verbal ou le rapport (Apave, Bureau Veritas, Socotec, Dekra, Sicli, Autosur…), l'immatriculation ou
  l'équipement, la date du contrôle, le résultat (contre-visite sous 2 mois) et la date du prochain contrôle (lue, ou
  calculée avec la périodicité réglementaire). Rappel 1 mois avant pour prendre rendez-vous. « Contrôle effectué »
  planifie automatiquement le suivant ; scanner le nouveau PV d'un même véhicule ou équipement remplace l'ancienne
  fiche. Les contrôles apparaissent dans « Échéances par service » (en retard, dans les 90 jours) et dans l'export CSV.
- **Offres pour les contrôles** : avec l'accord « Contrôles & vérifications », chaque contrôle à venir devient un lead
  (type `controle` : catégorie, organisme actuel, équipement, date du prochain contrôle, périodicité) pour les centres de
  contrôle technique et organismes concurrents. L'immatriculation n'est jamais transmise. Le lead est retiré quand le
  contrôle est fait (celui du suivant le remplace), désactivé, supprimé, ou quand l'accord est retiré.
  Export : `GET /api/admin/leads?type=controle&avant=2027-06-30&format=csv`.
- **Registre des contrats de l'entreprise, par service** : l'équipe définit ses services (Direction, Achats, RH,
  Informatique… modifiables) ; chaque fiche Pro est rattachée à un service et suivie par une personne. Chacun choisit
  les services qu'il suit : il reçoit les rappels de ces services et ceux des fiches qu'il suit, pas les autres.
  Écran « Échéances par service » (onglet Contrats en Pro, ou Mon équipe) : contrats regroupés par service, coût annuel
  par service, dates limites, responsable, filtres « Mes services » / « Suivis par moi », export CSV du registre.
- **Date du rappel libre** : la date proposée vient du document (ex. résiliation avant le 1er juillet) et le rappel
  peut être mis 1 semaine / 1 mois / 2 mois / 4 mois avant, ou à n'importe quelle date (ex. le 1er mars), dès l'écran
  « Document lu » ou dans la fiche. Le jour choisi apparaît dans l'agenda (« Rappel : résilier … »).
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
| `GET /api/offres?categorie=TEL-MOB` ou `?domaine=ASS` | Offres partenaires (catalogue de démo dans `src/server/offres.ts`) |
| `POST /api/leads`, `DELETE /api/leads` | Enregistrement d'un lead consenti / retrait du consentement |
| `POST /api/evenements/participation` | Partage de participation et liste des autres invités |
| `POST /api/equipes`, `DELETE /api/equipes` | Créer / rejoindre une équipe Pro (code d'invitation), la quitter |
| `POST /api/equipes/services` | Services de l'entreprise et services suivis par le membre |
| `POST /api/equipes/synchro` | Envoi et réception des fiches Pro partagées (`Authorization: Bearer <jeton du membre>`) |
| `GET /api/admin/leads?espace=pro&categorie=FOU&avant=2027-07-01&format=csv` | Export des leads (en-tête `Authorization: Bearer $ADMIN_TOKEN`) |

Variables d'environnement du serveur (fichier `.env.local`, jamais dans l'app) :

```bash
ANTHROPIC_API_KEY=...        # facultatif : lecture par Claude (console.anthropic.com)
ADMIN_TOKEN=...              # 16 caractères minimum, protège l'export des leads
DATA_DIR=.donnees-serveur    # stockage JSON de développement
```

Sans `ANTHROPIC_API_KEY`, tout reste gratuit : les textes et les PDF numériques sont lus par les règles locales,
et la version web lit les photos et les PDF scannés dans le navigateur (tesseract.js et pdf.js, copiés dans
`public/ocr` par `npm install`). Sur iPhone / Android, cette lecture demandera la version installable
(reconnaissance de texte du système) ; dans Expo Go, une photo non lue est jointe à une fiche à compléter.

En production : déployer avec EAS Hosting (`npx eas-cli@latest deploy`), renseigner l'URL dans
`app.json` (`expo-router` → `origin`) ou `EXPO_PUBLIC_API_URL`, et remplacer `src/server/stockage.ts`
par une vraie base de données (le stockage fichier ne persiste pas en serverless).

Équipes en production : le code d'invitation suffit pour rejoindre une équipe. Prévoir des comptes avec
connexion (e-mail ou SSO de l'entreprise), la validation des nouveaux membres par un administrateur,
la limitation des tentatives de code, et un stockage des photos/PDF partagés.

## Avant de vendre des leads (RGPD)

- Consentement libre, spécifique et séparé (déjà en place : texte versionné, horodaté, retirable).
  Le texte doit nommer les catégories de partenaires ; changer `VERSION_CONSENTEMENT` à chaque modification.
- Les leads Pro (contrats de l'espace Pro) portent la raison sociale et les coordonnées pro du Profil ;
  le consentement est en version `2026-12-v4` (par domaine, contrôles obligatoires inclus) : les utilisateurs déjà inscrits le redonnent.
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
