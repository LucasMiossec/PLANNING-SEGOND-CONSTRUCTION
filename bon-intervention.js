import { ref, onValue, update } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { db, sessionActive, estRefuse } from "./session-employe.js";

const PAGE_PIN = "connexion-employe.html?suite=bi";
if (!(await sessionActive())) {
  window.location.replace(PAGE_PIN);
  throw new Error("Connexion employé requise");
}

// Structure en base :
//   bons_intervention/items/0001, 0002...   -> les BI enregistrés (lisibles par la direction seulement)
//   bons_intervention/numeros/0001, 0002... -> les numéros déjà pris, sans aucune donnée client

// === DOM ===
const $ = (id) => document.getElementById(id);
const form = $("biForm");
const btnSave = $("btnSave");
const erreursBox = $("erreurs");
const prochainNumero = $("prochainNumero");

const CHAMPS = {
  client: "Client",
  adresse: "Adresse",
  tel: "Téléphone",
  dateAppel: "Date de l'appel",
  dateIntervention: "Date et heure de l'intervention",
  intervenant: "Intervenant",
  motif: "Motif de l'intervention",
  travaux: "Travaux effectués",
  materiel: "Matériel",
  heures: "Nombre d'heures",
  deplacement: "Déplacement",
  nbPersonnes: "Nombre de personnels"
};

const DRAFT_KEY = "bi_brouillon";
Object.keys(CHAMPS).forEach(k => { if ("maxLength" in $(k)) $(k).maxLength = 3000; });

// === NAVIGATION ===
$("retour").addEventListener("click", () => (window.location.href = "employes.html"));
$("btnFermer").addEventListener("click", () => (window.location.href = "employes.html"));

// === PREMIER NUMÉRO DISPONIBLE ===
const numerosRef = ref(db, "bons_intervention/numeros");
const pad4 = n => String(n).padStart(4, "0");
let numerosOccupes = new Set();
const numerosRefuses = new Set(); // déjà pris mais absents de la liste
function premierLibre(occupes) {
  let n = 1;
  while (occupes.has(pad4(n)) || numerosRefuses.has(pad4(n))) n++;
  return pad4(n);
}
onValue(numerosRef, snap => {
  numerosOccupes = new Set(Object.keys(snap.val() || {}));
  prochainNumero.textContent = premierLibre(numerosOccupes);
});

// === SIGNATURES (canvas tactile) ===
function creerPad(canvas) {
  const ctx = canvas.getContext("2d");
  let dessine = false;
  let vide = true;

  function init() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#000";
    vide = true;
  }

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener("pointerdown", (e) => {
    dessine = true;
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.stroke();
    vide = false;
    canvas.classList.remove("err");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dessine) return;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });
  const stop = () => (dessine = false);
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);

  init();
  return {
    init,
    estVide: () => vide,
    data: () => canvas.toDataURL("image/jpeg", 0.6)
  };
}

const padVisa = creerPad($("padVisa"));
const padClient = creerPad($("padClient"));
const pads = { visa: padVisa, client: padClient };

document.querySelectorAll(".sig-clear").forEach((b) =>
  b.addEventListener("click", () => pads[b.dataset.pad].init())
);

// === BROUILLON LOCAL (si le téléphone se ferme, on ne perd rien) ===
// Un brouillon n'est PAS un BI : il ne reçoit aucun numéro.
function sauverBrouillon() {
  const d = {};
  Object.keys(CHAMPS).forEach((k) => (d[k] = $(k).value));
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) {}
}

function chargerBrouillon() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"); } catch (e) {}
  Object.keys(CHAMPS).forEach((k) => { if (d[k] !== undefined) $(k).value = d[k]; });

  // Préremplissages
  if (!$("intervenant").value) {
    $("intervenant").value = localStorage.getItem("employe") || "";
  }
  if (!$("dateAppel").value) {
    const t = new Date();
    $("dateAppel").value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }
}

form.addEventListener("input", (e) => {
  e.target.classList.remove("err");
  sauverBrouillon();
});

function viderFormulaire() {
  Object.keys(CHAMPS).forEach((k) => ($(k).value = ""));
  padVisa.init();
  padClient.init();
  try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  chargerBrouillon();
  erreursBox.hidden = true;
}

$("btnReset").addEventListener("click", () => {
  if (confirm("Vider tout le brouillon ?")) viderFormulaire();
});

// === VALIDATION : le BI doit être TOTALEMENT rempli ===
function valider() {
  const manques = [];
  Object.entries(CHAMPS).forEach(([k, label]) => {
    const el = $(k);
    el.classList.remove("err");
    const v = el.value.trim();
    let ok = v !== "";
    if (k === "heures") ok = parseFloat(v) > 0;
    if (k === "nbPersonnes") ok = parseInt(v, 10) >= 1;
    if (!ok) { manques.push(label); el.classList.add("err"); }
  });
  if (padVisa.estVide()) { manques.push("Visa responsable"); $("padVisa").classList.add("err"); }
  if (padClient.estVide()) { manques.push("Signature client"); $("padClient").classList.add("err"); }
  return manques;
}

// === ENREGISTREMENT ===
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const manques = valider();
  if (manques.length) {
    erreursBox.hidden = false;
    erreursBox.innerHTML = `<b>BI incomplet — il n'est pas enregistré et ne prend pas de numéro.</b><ul>${manques.map((m) => `<li>${m}</li>`).join("")}</ul>`;
    erreursBox.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  erreursBox.hidden = true;

  if (!navigator.onLine) {
    alert("Pas de connexion. Le BI n'est pas enregistré (le brouillon est conservé). Réessaie quand le réseau revient.");
    return;
  }

  btnSave.disabled = true;
  btnSave.textContent = "Enregistrement…";

  try {
    const bi = {
      metier: localStorage.getItem("metier") || "",
      creeLe: new Date().toISOString(),
      visaResponsable: padVisa.data(),
      signatureClient: padClient.data()
    };
    Object.keys(CHAMPS).forEach(k => bi[k] = $(k).value.trim());

    // Le BI et son numéro sont écrits ensemble. Les règles Firebase refusent un numéro
    // déjà pris : on passe alors au suivant, donc jamais de doublon.
    let numeroAttribue = null;
    for (let essai = 0; essai < 300 && !numeroAttribue; essai++) {
      const numero = premierLibre(numerosOccupes);
      try {
        await update(ref(db, "bons_intervention"), {
          [`items/${numero}`]: { ...bi, numero },
          [`numeros/${numero}`]: true
        });
        numeroAttribue = numero;
      } catch (err) {
        if (!estRefuse(err)) throw err;
        if (!(await sessionActive())) {
          alert("Ta session a expiré. Le brouillon est conservé (sauf les signatures) : reconnecte-toi avec ton code PIN.");
          window.location.replace(PAGE_PIN);
          return;
        }
        numerosRefuses.add(numero);
      }
    }
    if (!numeroAttribue) throw new Error("Enregistrement non validé");

    try { localStorage.removeItem(DRAFT_KEY); } catch (e2) {}
    $("succesNum").textContent = "BI n° " + numeroAttribue;
    $("succes").hidden = false;
  } catch (err) {
    console.error(err);
    alert("Échec de l'enregistrement. Ton brouillon est conservé. Réessaie.");
  } finally {
    btnSave.disabled = false;
    btnSave.textContent = "💾 Enregistrer le bon d'intervention";
  }
});

$("btnNouveau").addEventListener("click", () => {
  $("succes").hidden = true;
  viderFormulaire();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// === INIT ===
chargerBrouillon();