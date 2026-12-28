// Session employé : le PIN n'est plus lu par la page, il est vérifié par les règles Firebase.
// Aucun compte à créer : Firebase donne un identifiant anonyme au téléphone,
// et les règles n'ouvrent une session que si le PIN envoyé est le bon.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getDatabase, ref, get, set, update, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { firebaseConfig } from "./auth-config.js";

// Application Firebase séparée : un cadre connecté sur le même ordinateur n'est pas déconnecté.
const app = getApps().find(a => a.name === "employe") || initializeApp(firebaseConfig, "employe");
const auth = getAuth(app);
export const db = getDatabase(app);

const CLE = "segond_pin_session";
const DUREE_SESSION = 24 * 60 * 60 * 1000; // même durée que dans les règles Firebase
const FENETRE_ESSAIS = 60 * 60 * 1000;     // 10 essais par heure, compté par les règles Firebase
const ESSAIS_MAX = 10;

export function estRefuse(err) {
  return /permission[_ ]denied/i.test(`${err?.code} ${err?.message}`);
}

// Renvoie "ok", "incorrect", "bloque" ou "non-configure".
export async function connecterAvecPin(metier, employe, pin) {
  await auth.authStateReady();
  const { uid } = auth.currentUser || (await signInAnonymously(auth)).user;
  const chemin = `tentatives/${metier}/${employe}`;

  // 1. Enregistrer l'essai. Les règles refusent un compteur faux ou un 11e essai.
  const c = (await get(ref(db, `${chemin}/compteur`))).val();
  const neuf = { n: 1, d: serverTimestamp() };
  const suite = c && { n: c.n + 1, d: c.d };
  // L'heure du téléphone peut être fausse : si la première forme est refusée, on tente l'autre.
  const formes = !c ? [neuf] : c.d > Date.now() - FENETRE_ESSAIS ? [suite, neuf] : [neuf, suite];
  let accepte = false;
  for (const compteur of formes) {
    try {
      await set(ref(db, chemin), { essai: { uid, pin, t: serverTimestamp() }, compteur });
      accepte = true;
      break;
    } catch (err) {
      if (!estRefuse(err)) throw err;
    }
  }
  if (!accepte) return c?.n >= ESSAIS_MAX ? "bloque" : "non-configure";

  // 2. Ouvrir la session. Les règles refusent si le PIN de l'essai n'est pas le bon.
  try {
    await update(ref(db), {
      [`sessions/${uid}`]: { metier, employe, t: serverTimestamp() },
      [chemin]: null
    });
  } catch (err) {
    if (estRefuse(err)) return "incorrect";
    throw err;
  }
  sessionStorage.setItem(CLE, JSON.stringify({ metier, employe }));
  return "ok";
}

// Renvoie { metier, employe } si la session est encore valable, sinon null.
export async function sessionActive() {
  let locale = null;
  try { locale = JSON.parse(sessionStorage.getItem(CLE) || "null"); } catch { /* session illisible */ }
  if (!locale?.metier || !locale?.employe) return null;

  await auth.authStateReady();
  const uid = auth.currentUser?.uid;
  let s = null;
  if (uid) {
    try { s = (await get(ref(db, `sessions/${uid}`))).val(); }
    catch (err) { if (!estRefuse(err)) return locale; } // réseau coupé : la page affichera son propre message
  }
  if (s?.metier === locale.metier && s?.employe === locale.employe && s.t > Date.now() - DUREE_SESSION) return locale;
  sessionStorage.removeItem(CLE);
  return null;
}
