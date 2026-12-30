// ================= ONGLET HISTORIQUE (admin) =================
// Lecture seule : affiche ce que les cadres et les employés ont modifié, jour par jour.
import { getDatabase, ref, query, limitToLast, onValue } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
const db = getDatabase(), $ = id => document.getElementById(id);
const liste = $("hist-list"), info = $("hist-info"), suite = $("hist-plus"), recherche = $("hist-recherche");
const format = o => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", ...o });
const JOUR = format({ dateStyle: "full" }), HEURE = format({ hour: "2-digit", minute: "2-digit" }), COMPLET = format({ dateStyle: "short", timeStyle: "medium" });
let limite = 100, arreter = null, entrees = [], role = "";

const el = (balise, classe, texte) => { const x = document.createElement(balise); if (classe) x.className = classe; if (texte !== undefined) x.textContent = texte; return x; };
const nomDuJour = t => {
  const j = JOUR.format(t);
  return j === JOUR.format(Date.now()) ? "Aujourd'hui" : j === JOUR.format(Date.now() - 864e5) ? "Hier" : j[0].toUpperCase() + j.slice(1);
};

function afficher() {
  const q = recherche.value.trim().toLocaleLowerCase("fr"), fragment = document.createDocumentFragment();
  const vus = entrees.filter(e => (!role || e.role === role) && `${e.auteur} ${e.action}`.toLocaleLowerCase("fr").includes(q));
  let jour = null;
  vus.forEach((e, i) => {
    const j = nomDuJour(e.horodatage);
    if (j !== jour) { jour = j; fragment.append(el("li", "ad-groupe", j)); }
    const ligne = el("li", "hist-ligne " + (e.role === "cadre" ? "hist-cadre" : "hist-employe")), heure = el("time", "", HEURE.format(e.horodatage)), texte = el("div", "hist-texte"), tete = el("p");
    ligne.style.setProperty("--i", Math.min(i, 14));
    heure.dateTime = new Date(e.horodatage).toISOString(); heure.title = COMPLET.format(e.horodatage);
    tete.append(el("strong", "", e.auteur), el("span", "hist-role", e.role === "cadre" ? "Cadre" : "Employé"));
    texte.append(tete, el("p", "hist-action", e.action));
    ligne.append(heure, texte);
    fragment.append(ligne);
  });
  liste.replaceChildren(fragment);
  info.textContent = vus.length ? `${vus.length} sur les ${entrees.length} dernières modifications, heure de Paris`
    : entrees.length ? "Aucun résultat dans les modifications affichées." : "Aucune modification enregistrée pour le moment.";
}

function charger() {
  arreter?.();
  info.textContent = "Chargement…"; suite.hidden = true;
  arreter = onValue(query(ref(db, "historique"), limitToLast(limite + 1)), snap => {
    const lignes = [];
    snap.forEach(item => {
      const e = item.val();
      if (["cadre", "employe"].includes(e?.role) && typeof e.action === "string" && typeof e.auteur === "string" &&
          Number.isFinite(e.horodatage) && Number.isFinite(new Date(e.horodatage).getTime())) lignes.push(e);
    });
    suite.hidden = snap.size <= limite;
    entrees = lignes.sort((a, b) => b.horodatage - a.horodatage).slice(0, limite);
    afficher();
  }, () => {
    liste.replaceChildren(); entrees = []; suite.hidden = true;
    info.textContent = "Lecture impossible. Vérifie les droits Firebase sur l'historique.";
  });
}

recherche.oninput = afficher;
document.querySelectorAll("[data-hist-role]").forEach(b => { b.onclick = () => {
  role = b.dataset.histRole;
  document.querySelectorAll("[data-hist-role]").forEach(x => { x.classList.toggle("active", x === b); x.setAttribute("aria-pressed", x === b); });
  afficher();
}; });
suite.onclick = () => { limite += 100; charger(); };
document.querySelectorAll(".tab-btn").forEach(b => b.addEventListener("click", () => {
  if (b.dataset.tab === "historique") charger(); else { arreter?.(); arreter = null; }
}));
if (!$("tab-historique").hidden) charger();
