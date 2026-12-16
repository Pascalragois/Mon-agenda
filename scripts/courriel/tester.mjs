/**
 * Vérifie le branchement du transfert d'e-mails en imitant le service de réception (format Postmark).
 * 1. Dans l'appli : Profil › Mon adresse Reminder › Créer mon adresse, puis copier l'adresse.
 * 2. node scripts/courriel/tester.mjs https://votre-site <COURRIEL_SECRET> <adresse> [document.pdf]
 * 3. Rouvrir l'appli : la carte « 1 e-mail reçu à ajouter » apparaît sur l'accueil.
 */
import fs from 'node:fs';
import path from 'node:path';

const [site, secret, adresse, fichier] = process.argv.slice(2);
if (!site || !secret || !adresse) {
  console.log('Usage : node scripts/courriel/tester.mjs https://votre-site <secret> <adresse> [document.pdf]');
  process.exit(1);
}
const etat = await fetch(new URL('/api/courriel', site)).then((r) => r.json()).catch(() => null);
if (!etat?.actif) {
  console.log('✗ Le serveur ne propose pas le transfert : définir COURRIEL_SECRET et COURRIEL_DOMAINE (ou COURRIEL_ADRESSE), puis redéployer.');
  process.exit(1);
}
console.log('✓ Transfert actif, domaine :', etat.domaine);
const sousAdresse = adresse.split('@')[0].split('+')[1] ?? '';
const pieces = fichier
  ? [{ Name: path.basename(fichier), ContentType: fichier.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg', Content: fs.readFileSync(fichier).toString('base64') }]
  : [];
const r = await fetch(new URL('/api/courriel', site), {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-reminder-secret': secret },
  body: JSON.stringify({
    From: 'test@exemple.fr',
    To: adresse,
    MailboxHash: sousAdresse,
    Subject: 'Test Reminder : contrat box internet',
    TextBody: 'Votre contrat Box internet à 39,99 € par mois. Échéance le 25/01/2027, préavis d’un mois.',
    Attachments: pieces,
  }),
});
console.log(r.ok ? '✓ E-mail de test déposé : ouvrez l’appli.' : `✗ Refusé (${r.status}) : ${r.status === 401 ? 'secret incorrect' : await r.text()}`);
