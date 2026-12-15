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

## En cas de problème

Faire une photo de l'écran du Terminal et l'envoyer à Claude.
