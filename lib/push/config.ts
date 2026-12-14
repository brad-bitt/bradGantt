/**
 * Clé publique VAPID : elle identifie ce serveur auprès des services de push (Apple, Google,
 * Mozilla). Publique par nature, elle est en dur pour ne demander qu'UNE variable sur Vercel :
 * la clé privée, `VAPID_PRIVATE_KEY`, qui doit former une paire avec celle-ci.
 *
 * Changer l'une impose de changer l'autre, et rend caducs tous les abonnements existants :
 * chacun devra réactiver les notifications sur son appareil.
 */
export const VAPID_PUBLIC_KEY = 'BIuGnH5mL5D8DhXkWtMugGP3yVrk09Q85W2gHPMpKJsx5RIHdoBtmzrcsDgexHAyQnXcS1u93G72GmIwW2bs-EA'

/** Contact exigé par le protocole VAPID, transmis aux services de push en cas d'abus. */
export const VAPID_SUBJECT = 'https://brad-gantt.vercel.app'
