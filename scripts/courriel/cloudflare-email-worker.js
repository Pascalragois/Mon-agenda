/**
 * Cloudflare Email Routing → Reminder (si votre domaine est chez Cloudflare ; gratuit).
 * 1. Workers & Pages › Créer un Worker, coller ce fichier, ajouter la dépendance « postal-mime ».
 * 2. Variables du Worker : REMINDER_URL = https://votre-site/api/courriel ; REMINDER_SECRET = le COURRIEL_SECRET (en secret).
 * 3. Email › Email Routing › Routing rules › Catch-all › Send to a Worker › ce Worker.
 * 4. Sur le serveur Reminder : COURRIEL_DOMAINE = le domaine (ou sous-domaine) routé, COURRIEL_SECRET.
 */
// eslint-disable-next-line import/no-unresolved -- dépendance du Worker Cloudflare, pas de l'appli
import PostalMime from 'postal-mime';

const enBase64 = (contenu) => {
  const octets = typeof contenu === 'string' ? new TextEncoder().encode(contenu) : new Uint8Array(contenu);
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
};

export default {
  async email(message, env) {
    const mail = await PostalMime.parse(message.raw);
    const r = await fetch(env.REMINDER_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-reminder-secret': env.REMINDER_SECRET },
      body: JSON.stringify({
        to: message.to,
        from: mail.from?.address ?? message.from,
        subject: mail.subject ?? '',
        text: mail.text ?? '',
        attachments: (mail.attachments ?? []).map((a) => ({ filename: a.filename ?? 'document', contentType: a.mimeType, content: enBase64(a.content) })),
      }),
    });
    if (!r.ok) message.setReject(`Reminder indisponible (${r.status})`);
  },
};
