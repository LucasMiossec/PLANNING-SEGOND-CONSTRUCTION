// ================= ONGLET CHANTIERS : heures totales par chantier =================
// Lecture seule : ce fichier calcule à partir des feuilles d'heures, il n'enregistre rien.
const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const METIERS = { electricite: "Électricité", plomberie: "Plomberie", menuiserie: "Menuiserie", peinture: "Peinture", maconnerie: "Maçonnerie" };
const SANS_CHANTIER = "Chantier non précisé";
import { choixMois } from "./choix-mois.js?v=1";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cle = s => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const nom = x => (typeof x === "object" && x ? x.nom || x.name || Object.values(x)[0] || "" : String(x ?? "")).toString().trim();
const h = v => (Math.round(v * 100) / 100).toLocaleString("fr-FR") + " h";
const moisDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const jourDe = d => `${moisDe(d)}-${String(d.getDate()).padStart(2, "0")}`;
const nomMois = (m, long) => new Date(m + "-01T12:00").toLocaleDateString("fr-FR", long ? { month: "long", year: "numeric" } : { month: "short" });

let chantiers = [], mois = moisDe(new Date()), filtre = "encours", type = "tout", periode = 26, suivi = null, anime = true, glisse = false;
const calme = matchMedia("(prefers-reduced-motion: reduce)").matches, DOUX = "cubic-bezier(.2,.8,.2,1)";
const ouverts = new Set();

// Une semaine peut être rangée sous le dimanche (heure UTC) ou sous le lundi.
// Si un salarié a les deux pour la même semaine, le lundi l'emporte (jamais compté deux fois).
function semaines(feuilles) {
  const res = new Map();
  Object.keys(feuilles || {}).sort().forEach(k => {
    const d = new Date(k + "T12:00");
    if (isNaN(d)) return;
    if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    res.set(jourDe(d), { lundi: d, fiches: { ...res.get(jourDe(d))?.fiches, ...feuilles[k] } });
  });
  return res;
}

export function calculer(data) {
  const parCle = new Map();
  const prendre = n => {
    const k = cle(n);
    if (!parCle.has(k)) parCle.set(k, { k, nom: String(n).trim(), total: 0, mois: {}, semaines: {}, metiers: {}, fin: null, liste: false });
    return parCle.get(k);
  };
  Object.values(data.chantiers || {}).map(nom).filter(Boolean).forEach(n => { prendre(n).liste = true; });

  // Un même prénom peut être inscrit dans deux corps d'état. Le bon est celui où il a son code PIN
  // (c'est là qu'il se connecte pour remplir ses heures). Sinon on regarde où il est planifié.
  const metierDe = {}, lire = (o, n) => { const k = Object.keys(o || {}).find(x => cle(x) === cle(n)); return k === undefined ? undefined : o[k]; };
  Object.entries(data.employes || {}).forEach(([m, liste]) => Object.values(liste || {}).map(nom).filter(Boolean).forEach(e => {
    const l = metierDe[cle(e)] ??= []; if (!l.includes(m)) l.push(m);
  }));
  const plan = Object.entries(data.planning || {}).filter(([d]) => /^\d{4}-\d\d-\d\d$/.test(d));
  const memoire = new Map();
  const metierDuMoment = (emp, lundi) => {
    const tous = metierDe[cle(emp)]; if (!tous) return "Ancien salarié";
    const debut = jourDe(lundi), k = cle(emp) + debut; if (memoire.has(k)) return memoire.get(k);
    const garder = (l, f) => { const g = l.filter(f); return g.length ? g : l; };
    let l = garder(tous, m => { const f = lire(data.planning?.finEmploye?.[m], emp); return !f || f >= debut; });
    l = garder(l, m => lire(data.codes_pin_employes?.[m], emp)?.pin);
    if (l.length > 1) {
      const d = new Date(lundi); d.setDate(d.getDate() + 6); const fin = jourDe(d);
      for (const jours of [plan.filter(([x]) => x >= debut && x <= fin), plan]) {
        const n = l.map(m => jours.filter(([, v]) => lire(v?.[m], emp)).length), max = Math.max(...n);
        if (max) l = l.filter((_, i) => n[i] === max);
        if (l.length === 1) break;
      }
    }
    const res = l.map(m => METIERS[m] || m).join(" ou "); memoire.set(k, res); return res;
  };

  semaines(data.feuilles_heures).forEach(({ lundi, fiches }) => Object.entries(fiches).forEach(([emp, lignes]) => Object.values(lignes || {}).forEach(l => {
    const heures = parseFloat(String(l?.heures ?? "").replace(",", ".")) || 0, i = JOURS.indexOf(l?.jour);
    if (!heures || i < 0) return;
    const d = new Date(lundi); d.setDate(d.getDate() + i);
    const c = prendre(String(l.chantier ?? "").trim() || SANS_CHANTIER), m = moisDe(d), t = metierDuMoment(emp, lundi);
    c.total += heures;
    c.semaines[jourDe(lundi)] = (c.semaines[jourDe(lundi)] || 0) + heures;
    c.mois[m] = (c.mois[m] || 0) + heures;
    const metier = c.metiers[t] ??= { total: 0, mois: {}, employes: {} }, salarie = metier.employes[emp] ??= { total: 0, mois: {} };
    [metier, salarie].forEach(x => { x.total += heures; x.mois[m] = (x.mois[m] || 0) + heures; });
  })));

  // Une fin de chantier peut être rangée sous « AF 26%2F101 » ou, dans les anciennes données, sous « AF 26 » puis « 101 ».
  const lireFins = (o, debut) => Object.entries(o || {}).forEach(([k, fin]) => {
    let n = k; try { n = decodeURIComponent(k); } catch {}
    n = debut + n;
    if (fin && typeof fin === "object") return lireFins(fin, n + "/");
    const c = parCle.get(cle(n)); if (c && typeof fin === "string") c.fin = fin;
  });
  lireFins(data.planning?.finChantier, "");
  return [...parCle.values()];
}

// Une affaire commence par « AF » dans la liste des chantiers. Tout le reste est une intervention.
export const estAffaire = c => /^af(?![a-zà-ÿ])/i.test(c.nom);
// Terminé = retiré de la liste dans la page cadres : soit il a une date de fin, soit (anciennes suppressions)
// il n'est plus du tout dans la liste et n'existe que dans les feuilles d'heures.
const termine = c => c.nom !== SANS_CHANTIER && (!c.liste || (!!c.fin && c.fin <= jourDe(new Date())));

function detail(c) {
  const trier = o => Object.entries(o).sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], "fr"));
  const [a, m] = mois.split("-").map(Number), six = Array.from({ length: 6 }, (_, i) => moisDe(new Date(a, m - 6 + i, 1))), max = Math.max(...six.map(x => c.mois[x] || 0), 1);
  const metiers = trier(c.metiers), col = nomMois(mois, true).split(" ")[0];
  return `<div class="ch-detail">
    <div><h4>6 derniers mois</h4><div class="ch-mois">${six.map(x => `<div${x === mois ? ' class="actif"' : ""}><b>${c.mois[x] ? h(c.mois[x]) : ""}</b><i style="height:${Math.max(3, (c.mois[x] || 0) / max * 84)}px"></i><span>${nomMois(x)}</span></div>`).join("")}</div></div>
    <table class="ch-metiers"><thead><tr><th scope="col">Par corps d'état</th><th scope="col">Part</th><th scope="col">${col}</th><th scope="col">Total</th></tr></thead>
    ${metiers.map(([n, x]) => `<tbody><tr class="ch-metier"><th scope="rowgroup">${esc(n)}</th><td>${Math.round(x.total / c.total * 100)} %</td><td>${h(x.mois[mois] || 0)}</td><td>${h(x.total)}</td></tr>
      <tr class="ch-part"><td colspan="4"><span><i style="width:${x.total / c.total * 100}%"></i></span></td></tr>
      ${trier(x.employes).map(([e, y]) => `<tr><th scope="row">${esc(e)}</th><td></td><td>${h(y.mois[mois] || 0)}</td><td>${h(y.total)}</td></tr>`).join("")}</tbody>`).join("")}</table></div>`;
}

// Courbe des heures par semaine : tous les chantiers, et le chantier ouvert (ou le premier).
function graphe(suivie, dessiner = anime) {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - (lundi.getDay() + 6) % 7);
  const sem = Array.from({ length: periode }, (_, i) => { const d = new Date(lundi); d.setDate(d.getDate() - 7 * (periode - 1 - i)); return d; });
  const tous = sem.map(d => chantiers.reduce((s, c) => s + (c.semaines[jourDe(d)] || 0), 0)), un = sem.map(d => suivie?.semaines[jourDe(d)] || 0);
  const etroit = $("ch-graphe").clientWidth < 620, L = etroit ? 420 : 1200, H = etroit ? 230 : 270, g = 46, brut = Math.max(...tous, 1), pas = [10, 20, 50, 100, 200, 250, 500, 1000, 2000].find(p => brut / p <= 4) || 5000, haut = Math.ceil(brut / pas) * pas;
  const X = i => g + i * (L - g - 14) / (periode - 1), Y = v => H - 34 - v / haut * (H - 54);
  const trace = a => a.map((v, i) => { if (!i) return `M${X(0)} ${Y(v)}`; const m = (X(i - 1) + X(i)) / 2; return `C${m} ${Y(a[i - 1])} ${m} ${Y(v)} ${X(i)} ${Y(v)}`; }).join("");
  const zone = (a, cl) => `<path class="z ${cl}" d="${trace(a)}L${X(periode - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z"/><path class="t ${cl}" pathLength="1" d="${trace(a)}"/>`;
  let dernier = "", reperes = "", posX = -99;
  sem.forEach((d, i) => { const n = periode > 5 ? d.toLocaleDateString("fr-FR", { month: "short" }) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); if (n !== dernier && X(i) - posX > 52) { reperes += `<text x="${X(i)}" y="${H - 9}"${i ? ' text-anchor="middle"' : ""}>${n}</text>`; posX = X(i); } dernier = n; });
  $("ch-graphe").innerHTML = `<svg viewBox="0 0 ${L} ${H}" role="img" aria-label="Heures par semaine"><defs><linearGradient id="chR" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E0313B" stop-opacity=".5"/><stop offset="1" stop-color="#C4121D" stop-opacity=".02"/></linearGradient><linearGradient id="chB" x1="0" x2="0" y1="0" y2="1"><stop class="b1" offset="0"/><stop class="b2" offset="1"/></linearGradient></defs>
    ${Array.from({ length: haut / pas + 1 }, (_, i) => i * pas).map(v => `<path class="l" d="M${g} ${Y(v)}H${L - 14}"/><text x="${g - 10}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("")}${zone(tous, "r")}${suivie ? zone(un, "b") : ""}${reperes}<g class="vise" hidden><path class="v"/><circle class="r" r="5"/><circle class="b" r="5"/></g></svg><div class="ch-bulle" hidden></div>`;
  $("ch-graphe").classList.toggle("anime", dessiner);
  const svg = $("ch-graphe").querySelector("svg"), vise = svg.querySelector(".vise"), bulle = $("ch-graphe").querySelector(".ch-bulle");
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(periode - 1, Math.round(((e.clientX - r.left) / r.width * L - g) / (L - g - 14) * (periode - 1)))), k = r.width / L;
    vise.removeAttribute("hidden"); bulle.hidden = false;
    vise.querySelector("path").setAttribute("d", `M${X(i)} 14V${Y(0)}`);
    [[".r", tous], [".b", un]].forEach(([s, a]) => { const o = vise.querySelector("circle" + s); o.setAttribute("cx", X(i)); o.setAttribute("cy", Y(a[i])); o.style.display = s === ".b" && !suivie ? "none" : ""; });
    bulle.innerHTML = `<b>Semaine du ${sem[i].toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</b><span>Tous les chantiers <em>${h(tous[i])}</em></span>${suivie ? `<span>${esc(suivie.nom)} <em>${h(un[i])}</em></span>` : ""}`;
    bulle.style.left = Math.max(0, Math.min(r.width - bulle.offsetWidth, X(i) * k + (X(i) * k > r.width / 2 ? -bulle.offsetWidth - 14 : 14))) + "px";
  };
  svg.onpointerleave = () => { vise.setAttribute("hidden", ""); bulle.hidden = true; };
}

// Les grands chiffres défilent à l'ouverture de l'onglet, puis de l'ancienne valeur à la nouvelle.
function compter(el, v, suite) {
  const jeton = el.dataset.jeton = String(Math.random()), de = anime ? 0 : el.valeur ?? v; el.valeur = v;
  if (calme || de === v || $("tab-chantiers").hidden) { el.textContent = suite(v); return; }
  const t0 = performance.now(), duree = anime ? 900 : 450;
  const pas = t => { if (el.dataset.jeton !== jeton) return; const x = Math.max(0, Math.min(1, (t - t0) / duree)); el.textContent = suite(x < 1 ? Math.round(de + (v - de) * (1 - (1 - x) ** 3)) : v); if (x < 1) requestAnimationFrame(pas); };
  requestAnimationFrame(pas);
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const duType = (c, t) => t === "tout" || (c.nom !== SANS_CHANTIER && estAffaire(c) === (t === "af"));
const duStatut = (c, f) => f === "tous" || termine(c) === (f === "termines");
const surligner = (texte, q) => { const i = q ? texte.toLowerCase().indexOf(q) : -1; return i < 0 ? esc(texte) : esc(texte.slice(0, i)) + "<mark>" + esc(texte.slice(i, i + q.length)) + "</mark>" + esc(texte.slice(i + q.length)); };
// Chantier suivi par défaut dans le graphique : celui en cours qui a le plus d'heures sur la période affichée.
const aSuivre = () => {
  const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * (periode - 1)); const debut = jourDe(d);
  const somme = c => Object.entries(c.semaines).reduce((s, [k, v]) => s + (k >= debut ? v : 0), 0);
  return chantiers.find(c => c.k === suivi) || chantiers.filter(c => c.nom !== SANS_CHANTIER && !termine(c)).reduce((x, c) => somme(c) > (x ? somme(x) : 0) ? c : x, null);
};
const plusGros = () => chantiers.filter(c => c.nom !== SANS_CHANTIER).reduce((x, c) => c.total > (x?.total || 0) ? c : x, null);

function afficher() {
  const zone = $("ch-liste"); if (!zone) return;
  const q = cle($("ch-recherche").value), tri = $("ch-tri").value, m = c => c.mois[mois] || 0;
  const vus = chantiers.filter(c => duStatut(c, filtre) && duType(c, type) && cle(c.nom).includes(q)).sort((a, b) => (tri === "nom" ? 0 : tri === "mois" ? m(b) - m(a) : b.total - a.total) || a.nom.localeCompare(b.nom, "fr", { numeric: true }));
  const somme = f => chantiers.reduce((s, c) => s + f(c), 0), max = Math.max(...vus.map(c => c.total), 1);
  const vrais = chantiers.filter(c => c.nom !== SANS_CHANTIER), af = vrais.filter(estAffaire), inter = vrais.filter(c => !estAffaire(c)), finis = l => l.filter(termine).length;
  const [a, mm] = mois.split("-").map(Number), avant = moisDe(new Date(a, mm - 2, 1)), record = plusGros(), nomDuMois = nomMois(mois, true);
  $("ch-label-mois").textContent = nomDuMois;
  $("ch-col-mois").textContent = nomDuMois.split(" ")[0];
  $("ch-leg-mois").textContent = nomDuMois[0].toUpperCase() + nomDuMois.slice(1);
  compter($("ch-total-mois"), somme(m), h);
  $("ch-compare").textContent = `${nomDuMois} (${h(somme(c => c.mois[avant] || 0))} le mois d'avant)`;
  compter($("ch-nombre"), vrais.length - finis(vrais), String);
  $("ch-termines").textContent = `${pluriel(af.length - finis(af), "affaire")}, ${pluriel(inter.length - finis(inter), "intervention")}`;
  compter($("ch-tous"), vrais.length, String);
  $("ch-tous-info").textContent = finis(vrais) ? `dont ${pluriel(finis(vrais), "terminé")}` : "Aucun terminé";
  [["ch-af", af], ["ch-int", inter]].forEach(([id, l]) => { compter($(id), l.length - finis(l), String); $(id + "-info").textContent = `${h(l.reduce((s, c) => s + m(c), 0))} en ${nomDuMois.split(" ")[0]}`; });
  compter($("ch-premier"), record ? record.total : 0, h);
  $("ch-premier-nom").textContent = record ? record.nom + (termine(record) ? " (terminé)" : "") : "Aucune heure notée";
  $("ch-record").disabled = !record;
  const suivie = aSuivre();
  $("ch-suivi").textContent = suivie ? suivie.nom : ""; $("ch-suivi").parentElement.hidden = !suivie; graphe(suivie);
  [["chFiltre", filtre], ["chType", type], ["chPeriode", String(periode)]].forEach(([d, v]) => document.querySelectorAll(`[data-${d.replace(/[A-Z]/, x => "-" + x.toLowerCase())}]`).forEach(b => { const on = b.dataset[d] === v; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); }));
  $("ch-compte").textContent = `${pluriel(vus.filter(c => c.nom !== SANS_CHANTIER).length, "chantier")}, ${h(vus.reduce((s, c) => s + c.total, 0))} au total`;
  const places = glisse && !calme && vus.length <= 80 ? new Map([...zone.children].map(d => [d.dataset.k, d.getBoundingClientRect().top])) : null; glisse = false;
  zone.classList.toggle("anime", anime); anime = false;
  zone.innerHTML = vus.map((c, i) => `<details data-k="${esc(c.k)}"${ouverts.has(c.k) ? " open" : ""} style="--i:${Math.min(i, 14)}">
    <summary><span class="ch-nom">${surligner(c.nom, q)}${termine(c) ? '<em>Terminé</em>' : ""}</span>
      <span class="ch-barre"><i style="width:${c.total / max * 100}%"><u style="width:${c.total ? m(c) / c.total * 100 : 0}%"></u></i></span>
      <span class="ch-m">${h(m(c))}<small> en ${nomMois(mois)}</small></span><b class="ch-t">${h(c.total)}</b></summary>${c.total ? detail(c) : '<p class="ch-vide">Aucune heure notée sur ce chantier.</p>'}</details>`).join("")
    || `<p class="ch-vide">${q ? "Aucun chantier ne correspond à cette recherche." : "Aucun chantier ici pour le moment."}</p>`;
  // Les lignes glissent jusqu'à leur nouvelle place, les nouvelles apparaissent en douceur.
  if (places) [...zone.children].forEach(d => {
    const de = places.get(d.dataset.k), ecart = de === undefined ? 0 : de - d.getBoundingClientRect().top;
    if (de === undefined) d.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: DOUX });
    else if (ecart) d.animate([{ transform: `translateY(${ecart}px)` }, { transform: "none" }], { duration: 420, easing: DOUX });
  });
}

// Déplie ou replie un chantier en douceur.
function basculer(d) {
  const ouvrir = !d.open || d.dataset.ferme === "1", tete = d.querySelector("summary"), de = d.offsetHeight;
  d.getAnimations().forEach(a => a.cancel());
  if (ouvrir) { d.open = true; delete d.dataset.ferme; } else d.dataset.ferme = "1";
  if (calme) { d.open = ouvrir; delete d.dataset.ferme; return ouvrir; }
  d.style.overflow = "hidden";
  const a = d.animate([{ height: de + "px" }, { height: (ouvrir ? d.scrollHeight : tete.offsetHeight) + "px" }], { duration: ouvrir ? 380 : 260, easing: DOUX });
  a.onfinish = () => { d.style.overflow = ""; if (d.dataset.ferme === "1") { d.open = false; delete d.dataset.ferme; } };
  if (ouvrir) { d.classList.remove("vient"); void d.offsetWidth; d.classList.add("vient"); }
  return ouvrir;
}

export function majChantiers(data) { chantiers = calculer(data); afficher(); }

const decaler = n => {
  const [a, m] = mois.split("-").map(Number); mois = moisDe(new Date(a, m - 1 + n, 1)); glisse = true; afficher();
  if (!calme) $("ch-label-mois").animate([{ opacity: 0, transform: `translateX(${n * 16}px)` }, { opacity: 1, transform: "none" }], { duration: 300, easing: DOUX });
};
if ($("tab-chantiers")) {
  const trier = () => { glisse = true; afficher(); };
  choixMois($("ch-label-mois"), () => { const [a, m] = mois.split("-").map(Number); return new Date(a, m - 1, 1); }, (a, m) => {
    const [x, y] = mois.split("-").map(Number); decaler((a - x) * 12 + m + 1 - y);
  });
  $("ch-prec").onclick = () => decaler(-1);
  $("ch-suiv").onclick = () => decaler(1);
  $("ch-recherche").oninput = trier;
  $("ch-tri").onchange = trier;
  document.querySelectorAll("[data-ch-periode]").forEach(b => { b.onclick = () => { periode = +b.dataset.chPeriode; afficher(); graphe(aSuivre(), true); }; });
  document.querySelectorAll("[data-ch-filtre]").forEach(b => { b.onclick = () => { filtre = b.dataset.chFiltre; trier(); }; });
  document.querySelectorAll("[data-ch-type]").forEach(b => { b.onclick = () => { type = b.dataset.chType; trier(); }; });
  const voir = el => el.scrollIntoView({ behavior: calme ? "auto" : "smooth", block: "start" });
  // Les cartes du haut sont des raccourcis vers la liste.
  document.querySelectorAll("[data-ch-aller]").forEach(b => { b.onclick = () => { [filtre, type] = b.dataset.chAller.split(","); $("ch-recherche").value = ""; trier(); voir($("ch-carte")); }; });
  $("ch-record").onclick = () => {
    const c = plusGros(); if (!c) return;
    filtre = "tous"; type = "tout"; $("ch-recherche").value = ""; $("ch-tri").value = "total"; suivi = c.k; ouverts.add(c.k); trier(); voir($("ch-carte"));
  };
  document.querySelector('[data-tab="chantiers"]')?.addEventListener("click", () => requestAnimationFrame(() => { anime = true; afficher(); }));
  // Ouvrir un chantier affiche aussi sa courbe dans le graphique.
  $("ch-liste").addEventListener("click", e => {
    const d = e.target.closest("summary")?.parentElement; if (!d) return;
    e.preventDefault();
    const c = chantiers.find(x => x.k === d.dataset.k), ouvert = basculer(d);
    ouvert ? ouverts.add(d.dataset.k) : ouverts.delete(d.dataset.k);
    if (ouvert && c) { suivi = c.k; $("ch-suivi").textContent = c.nom; $("ch-suivi").parentElement.hidden = false; graphe(c, true); }
  });
  // Le graphique change de format quand sa place devient étroite ou large (téléphone, menu déroulé).
  let etroit = null;
  new ResizeObserver(([z]) => { const l = z.contentRect.width; if (!l) return; if ((l < 620) === etroit) return; const premier = etroit === null; etroit = l < 620; if (!premier) afficher(); }).observe($("ch-graphe"));
}
