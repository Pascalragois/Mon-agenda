# Installer et essayer Mon Agenda depuis un ordinateur

Il faut un ordinateur (Mac ou Windows) et, sur le téléphone ou l'iPad, l'application **Expo Go**
(App Store / Play Store). L'ordinateur et le téléphone doivent être **sur le même Wi-Fi**.

## 1. Une seule fois : préparer l'ordinateur

1. Installer **Node.js** : https://nodejs.org → bouton « LTS » → installer comme un logiciel normal.
2. Installer **Git** : https://git-scm.com/downloads (déjà présent sur la plupart des Mac).
3. Ouvrir le **Terminal** :
   - Mac : Cmd + Espace, taper « Terminal », Entrée.
   - Windows : menu Démarrer, taper « cmd », Entrée.
4. Copier-coller ces lignes, une par une, avec Entrée après chacune :

   ```
   git clone https://github.com/Pascalragois/Mon-agenda.git
   cd Mon-agenda
   npm install
   ```

   GitHub peut demander de se connecter (le dépôt est privé) : utiliser votre compte Pascalragois.

## 2. Essayer l'application sur le téléphone ou l'iPad

Dans le Terminal, depuis le dossier Mon-agenda :

```
npx expo start
```

Un **QR code** s'affiche :
- iPhone / iPad : le scanner avec l'**appareil photo** ;
- Android : le scanner depuis **Expo Go**.

L'application s'ouvre dans Expo Go. Pour arrêter : Ctrl + C dans le Terminal.
La prochaine fois : ouvrir le Terminal, taper `cd Mon-agenda` puis `npx expo start`.

### Lecture des photos et PDF par Claude (facultatif)

Sans clé, le texte collé et les PDF « numériques » (contrats, factures, rapports générés par un
logiciel) sont lus par la lecture rapide. Une photo ou un PDF scanné est joint à une alerte que vous
complétez (titre, date). Pour que les photos et PDF scannés soient lus automatiquement :
1. Créer une clé sur https://console.anthropic.com (« API Keys », payant à l'usage).
2. Dans le dossier Mon-agenda, créer un fichier `.env.local` contenant une ligne :
   `ANTHROPIC_API_KEY=votre-clé`
3. Relancer `npx expo start`. Ce fichier n'est jamais envoyé sur GitHub.

## 3. Mettre l'application en ligne (version web, ouvrable dans Safari)

Avec le compte Expo (expo.dev) déjà créé :

```
npx eas-cli login
npx eas-cli init
npx expo export --platform web
npx eas-cli deploy --prod
```

- `login` : saisir l'identifiant et le mot de passe Expo.
- `init` : accepter de créer ou relier le projet (répondre « Y »).
- `deploy` : à la fin, une adresse en `https://….expo.app` s'affiche. L'ouvrir dans Safari sur
  l'iPad, puis **Partager → Sur l'écran d'accueil** pour avoir l'icône.

Après une modification de l'application : `git pull`, puis refaire les deux dernières commandes.

Limites de la version en ligne : pas de notifications ni d'ajout au calendrier du téléphone ;
les données d'équipe et d'offres sont gardées en mémoire du serveur (démonstration) tant qu'une
vraie base de données n'est pas branchée.

## Sauvegarde du compte

Dans **Profil → Sauvegarde**, l'utilisateur active la sauvegarde et reçoit une **clé de 32 caractères**
à noter en lieu sûr. Ensuite, tout est sauvegardé automatiquement quelques secondes après chaque changement :
rendez-vous, alertes, contrats, catégories, profil et documents joints (jusqu'à environ 9 Mo de documents).

- **Chiffrement de bout en bout** : les données sont chiffrées sur l'appareil (AES-256-GCM) avant d'être envoyées.
  Le serveur ne reçoit qu'un contenu illisible et ne peut pas retrouver la clé.
- **Nouveau téléphone** : sur le premier écran, « J'ai déjà utilisé Mon Agenda : récupérer mes données », puis la clé.
- **Deux appareils** : si une sauvegarde plus récente a été faite ailleurs, l'app le signale et demande quelle version garder.
- **Fichier de sauvegarde** : export d'une copie chiffrée (Fichiers, iCloud, Drive…), relisible avec la même clé.
- **Clé perdue = données irrécupérables** : c'est le prix de la confidentialité. L'app le dit clairement.

**Côté serveur**, les sauvegardes sont des fichiers dans le dossier `.donnees-serveur/sauvegardes`
(ou dans le dossier indiqué par la variable `DATA_DIR`). Il faut donc un hébergement **avec un disque permanent**
(un serveur ou un VPS). EAS Hosting n'a pas de disque : les sauvegardes y restent en mémoire et
disparaissent au redémarrage. L'app l'indique alors à l'utilisateur et lui conseille d'exporter un fichier.
Pour une mise en production, prévoir une base de données ou un stockage de fichiers.

## Envoyer un document ou un texte vers Mon Agenda depuis une autre app

Dans WhatsApp, Mail, Messages, Fichiers… : touchez **Partager** sur le PDF, la photo ou le texte, puis **Mon Agenda**.
Le document est lu aussitôt et la fiche est préparée (contrat, invitation, PV…), le document joint.

- **Application installée (iPhone, iPad, Android)** : « Mon Agenda » apparaît dans le menu Partager pour les PDF,
  les photos, les textes et les liens (5 documents au plus à la fois ; le premier PDF est lu, les autres sont signalés).
  Cela demande une **version compilée** de l'application : **Expo Go ne permet pas** d'apparaître dans le menu Partager.
  - Construire : `npx eas build --profile development --platform ios` (ou `android`), avec un compte Expo.
  - iOS : l'extension de partage utilise le groupe d'apps `group.fr.monagenda.app`. EAS Build le crée tout seul ;
    pour un autre compte Apple, changez `ios.bundleIdentifier` (et `android.package`) dans `app.json`.
- **Android, version web installée** (Chrome › « Ajouter à l'écran d'accueil ») : « Mon Agenda » apparaît aussi
  dans le menu Partager, pour les PDF, photos et textes. Le fichier passe par le serveur, qui le garde au plus
  10 minutes et l'efface dès que la page l'a repris.
- **iPhone / iPad, version web** : Safari ne permet pas à une version web d'apparaître dans le menu Partager.
  Pour un document, enregistrez-le (Fichiers ou Photos) puis ouvrez-le avec les boutons **Fichiers** / **Photos**
  de l'accueil. Pour un texte, un raccourci suffit (app **Raccourcis**, une seule fois) :
  1. Raccourcis › **+** › *Ajouter une action* › **Ouvrir les URL**.
  2. Dans l'URL, tapez l'adresse de l'application suivie de `/partage?texte=`, puis insérez la variable **Entrée du raccourci** (exemple : `https://votre-adresse/partage?texte=` + *Entrée du raccourci*).
  3. Réglages du raccourci (ⓘ) › activez **Afficher dans la feuille de partage**, type d'entrée **Texte**. Nommez-le « Mon Agenda ».
  4. Ensuite, dans n'importe quelle app : sélectionnez un texte › **Partager** › **Mon Agenda**.
- **Partout** : copiez le texte puis touchez **Coller** dans Mon Agenda. Dans l'application, un rappel « Vous avez copié un texte » s'affiche au retour.

## Transfert d'e-mails vers Reminder (facultatif)

Chaque utilisateur reçoit une adresse personnelle : il y transfère une facture, un contrat ou un rapport
de contrôle, et Reminder le lit comme un document partagé (carte « 1 e-mail reçu à ajouter » sur l'accueil).
Tant que ce n'est pas configuré, rien n'apparaît dans l'application.

**Prérequis : le serveur doit garder ses fichiers.** Les e-mails attendent sur le serveur que l'appli les relève.
Sur un hébergement sans disque (EAS Hosting), ils restent en mémoire d'une instance et peuvent se perdre.
Il faut donc un hébergement avec disque permanent (VPS, Render avec disque, Railway ou Fly.io avec volume),
avec `DATA_DIR` pointant vers ce disque, comme pour la sauvegarde.

### 1. Créer le secret

```
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

Le résultat est le `COURRIEL_SECRET` : il ne doit être donné qu'au service de réception.

### 2. Choisir le service de réception

**Le plus simple, sans nom de domaine : Postmark** (offre gratuite pour commencer)
1. Créer un compte sur postmarkapp.com, puis un *Server*.
2. Onglet *Default Inbound Stream* › *Settings* : noter l'adresse de réception, du type `abc123@inbound.postmarkapp.com`.
3. *Webhook URL* : `https://votre-site/api/courriel?secret=<COURRIEL_SECRET>` (laisser « Include raw email content » décoché).
4. Sur le serveur Reminder : `COURRIEL_ADRESSE=abc123@inbound.postmarkapp.com` et `COURRIEL_SECRET=…`.
   Chaque utilisateur reçoit alors `abc123+<code personnel>@inbound.postmarkapp.com`.

**Avec votre propre nom de domaine** (adresse du type `k3m9…@recu.votre-domaine.fr`)
- Sur le serveur Reminder : `COURRIEL_DOMAINE=recu.votre-domaine.fr` et `COURRIEL_SECRET=…`.
- **Cloudflare Email Routing** (gratuit, si le domaine est chez Cloudflare) : suivre l'en-tête de
  `scripts/courriel/cloudflare-email-worker.js` (Worker à coller, règle « Catch-all › Send to a Worker »).
- **Mailgun** (Receiving › Routes) : *Match recipient* `.*@recu.votre-domaine.fr`, action *Forward* vers
  `https://votre-site/api/courriel?secret=<COURRIEL_SECRET>`. Enregistrements MX donnés par Mailgun.
- **SendGrid** (Inbound Parse) : hôte `recu.votre-domaine.fr`, URL `https://votre-site/api/courriel?secret=<COURRIEL_SECRET>`,
  MX `mx.sendgrid.net`.
- **Postmark** avec domaine : MX du sous-domaine vers `inbound.postmarkapp.com`, *Inbound domain* renseigné.

Formats compris : JSON (Postmark, Worker Cloudflare, champs génériques `to`, `from`, `subject`, `text`,
`attachments[].filename/contentType/content`) et formulaire multipart (Mailgun, SendGrid).

### 3. Vérifier

1. Redéployer le serveur avec les variables, puis dans l'appli : **Profil › Mon adresse Reminder › Créer mon adresse**.
2. Depuis l'ordinateur : `node scripts/courriel/tester.mjs https://votre-site <COURRIEL_SECRET> <adresse> [un-document.pdf]`
   (vérifie la configuration et dépose un e-mail de test).
3. Rouvrir l'appli : la carte de l'e-mail reçu apparaît. Ensuite, essayer un vrai transfert depuis sa messagerie.

Seules les adresses créées depuis l'application reçoivent du courrier ; le premier PDF (ou la première photo)
est gardé, avec l'objet et le texte. Les e-mails sont effacés du serveur dès que l'application les relève,
et au plus tard après 30 jours.

## Appareils compatibles (depuis 2016)

| Appareil | Application (Expo Go ou App Store) | Version web (Safari / Chrome) |
|---|---|---|
| iPhone 8 et plus récents (2017 →) | Oui (iOS 16.4 minimum) | Oui |
| iPhone 7, iPhone SE (1re gén.), iPhone 6s (restés sous iOS 15) | Non | **Oui**, mise à jour iOS 15.8 conseillée |
| iPad 5e gén. (2017) et plus récents, iPad Pro (2016 →) | Oui | Oui |
| iPad Air 2, iPad mini 4 (restés sous iPadOS 15) | Non | **Oui** |
| Téléphones et tablettes Android 7.0 et plus récents (2016 →) | Oui | Oui |
| Android 6 (jamais mis à jour) | Non | Oui avec un Chrome récent, sinon non |

**Pour les appareils trop anciens pour l'application** : ouvrez l'adresse de la version web
dans Safari, touchez le bouton Partager puis **« Sur l'écran d'accueil »**. Mon Agenda apparaît
alors comme une application, avec son icône. Limite : sous iOS 15, Safari ne sait pas envoyer
de notifications ; les rappels restent visibles dans l'application, mais sans alerte sonore.

Sur tablette, l'écran peut tourner (portrait ou paysage) et le contenu reste centré.

## En cas de problème

Faire une photo de l'écran du Terminal et l'envoyer à Claude.

## Langues (français, anglais, espagnol)

L'application s'affiche dans la langue du téléphone si c'est l'anglais ou l'espagnol, sinon en français.
On peut la changer à la création du compte ou dans **Profil → Langue / Language / Idioma**.

Les règles restent celles du droit français (résiliation, contrôles obligatoires). La lettre de résiliation
reste en français, car elle s'adresse à une entreprise française.

Pour les développeurs :
- les textes sont écrits en français dans le code et passés à `t('…')` ; les traductions sont dans `src/i18n/en.ts` et `src/i18n/es.ts` ;
- `node scripts/i18n.mjs` liste les textes qui n'ont pas encore de traduction ;
- un texte sans traduction s'affiche en français.
