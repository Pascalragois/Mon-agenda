# Mon Agenda — rendez-vous, alertes, contrats

Application mobile Expo (SDK 58, Expo Router, TypeScript) pour gérer :

- **Rendez-vous** : date/heure, durée, lieu, contact, notes, rappel (15 min, 30 min, 1 h, la veille).
- **Alertes** : échéances et tâches avec priorité, notification à l'heure prévue, marquage « terminée ».
- **Contrats** : partenaire, référence, montant et périodicité, dates de début/fin, préavis, reconduction tacite.
  L'app calcule la date limite de résiliation et envoie un rappel 7 jours avant.
- **Accueil** : RDV du jour, alertes en retard, contrats à revoir (< 60 jours) et budget annuel des contrats.

Les données sont stockées sur le téléphone (AsyncStorage) ; les rappels sont des notifications locales.

## Lancer

```bash
npm install
npx expo start          # puis scanner le QR code avec Expo Go
npx expo start --web    # version navigateur (sans notifications)
```

## Structure

```
src/app/(tabs)/        onglets : index (accueil), rendez-vous, alertes, contrats
src/app/*/[id].tsx     formulaires (id = "nouveau" pour créer)
src/lib/store.tsx      état + persistance + replanification des rappels
src/lib/notifications.ts
src/lib/contrats.ts    statut, date limite de résiliation, coût annuel
src/components/        composants d'interface, sélecteur de date
```

## Vérifier

```bash
npm run typecheck
npx eslint .
```
