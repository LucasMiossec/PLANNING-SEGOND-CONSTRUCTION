import { journaliser, jourLong } from "./historique.js";
import { auth } from "./auth-guard.js";
// === FIREBASE (CDN v11) ===
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getDatabase, ref, get, set, update, child, onValue } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

// === CONFIGURATION FIREBASE ===
const firebaseConfig = {
  apiKey: "AIzaSyCe0hFb2nlkye4oEpZiHn3dK1GjEbdEpmE",
  authDomain: "planning-segond.firebaseapp.com",
  databaseURL: "https://planning-segond-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "planning-segond",
  storageBucket: "planning-segond.appspot.com",
  messagingSenderId: "951519078075",
  appId: "1:951519078075:web:1152d3023ed737b8afab9e"
};
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

async function enregistrerPlanning(changements, action) {
  const user = auth.currentUser;
  const nom = user?.displayName || user?.email?.split("@")[0] || "Cadre";
  try {
    await update(ref(db, "planning"), changements);
  } catch (err) {
    console.error(err);
    alert("Impossible d’enregistrer le planning. Vérifiez votre connexion et vos droits.");
    return false;
  }
  await journaliser(db, "cadre", nom, action);
  return true;
}

// === FONCTION DATE STANDARD ===
function formatDateLocale(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// === CLÉ FIREBASE SÛRE ===
// Firebase interdit . $ # [ ] / dans les clés : un chantier "AF 24/123" faisait échouer l'enregistrement.
function cleFirebase(nom) {
  return String(nom).replace(/[.$#\[\]\/%]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

// === ELEMENTS DOM ===
const retourBtn = document.getElementById("retour");
const dateInput = document.getElementById("date");
const metierInput = document.getElementById("metier");
const copierVeilleBtn = document.getElementById("copierVeille"); // ✅ Nouveau bouton
const employeSelect = document.getElementById("employe");
const nouvelEmployeInput = document.getElementById("nouvelEmploye");
const ajouterEmployeBtn = document.getElementById("ajouterEmploye");
const supprimerEmployeBtn = document.getElementById("supprimerEmploye");
const chantierSelect = document.getElementById("chantier");
const nouveauChantierInput = document.getElementById("nouveauChantier");
const ajouterChantierBtn = document.getElementById("ajouterChantier");
const supprimerChantierBtn = document.getElementById("supprimerChantier");
const ajouterCongeBtn = document.getElementById("ajouterConge");
const ajouterMaladieBtn = document.getElementById("ajouterMaladie");
const supprimerChantierJourBtn = document.getElementById("supprimerChantierJour");
const planningTable = document.getElementById("planningTable");

// === NAVIGATION DATE ===
let dateCourante = new Date();
dateCourante.setDate(dateCourante.getDate() + 1);

const dateAffichee = document.getElementById("dateAffichee");
const prevJourBtn = document.getElementById("prevJour");
const nextJourBtn = document.getElementById("nextJour");

// === VARIABLES ===
let planning = {};
let employesParMetier = {};
let chantiersDisponibles = [];

// === CHARGEMENT FIREBASE ===
async function chargerDepuisFirebase() {
  const dbRef = ref(db);

  const snapEmp = await get(child(dbRef, "employes"));
  employesParMetier = snapEmp.exists() ? snapEmp.val() : {};

  const snapCh = await get(child(dbRef, "chantiers"));
  let rawChantiers = snapCh.exists() ? snapCh.val() : [];

  // 🔧 Conversion de sécurité : force le format Tableau
  if (rawChantiers && typeof rawChantiers === 'object' && !Array.isArray(rawChantiers)) {
    chantiersDisponibles = Object.values(rawChantiers);
  } else {
    chantiersDisponibles = Array.isArray(rawChantiers) ? rawChantiers : [];
  }

  const snapPl = await get(child(dbRef, "planning"));
  planning = snapPl.exists() ? snapPl.val() : {};

  // Tri AF intelligent (uniquement s'il y a des données)
  if (chantiersDisponibles.length > 0) {
    chantiersDisponibles.sort((a, b) => {
      // Sécurité si 'a' ou 'b' n'est pas une chaîne de caractères
      const strA = String(a);
      const strB = String(b);
      const numA = parseInt(strA.match(/AF\s*\d{2}\/(\d+)/)?.[1] || 99999);
      const numB = parseInt(strB.match(/AF\s*\d{2}\/(\d+)/)?.[1] || 99999);
      return numA - numB;
    });
  }
}
// === REDIRECTION ADMIN ===
document.getElementById("btn-admin-link").addEventListener("click", () => {
  window.location.href = "admin.html";
});
// === FORMATAGE DATE FR ===
function formaterDateFr(date) {
  return date.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function majDateEtTableau() {
  dateAffichee.textContent = formaterDateFr(dateCourante);
  genererTableauPlanning(dateCourante);
}

// === MISE À JOUR DES LISTES AVEC FILTRE (FIN EMPLOYÉ/CHANTIER) ===
function chargerEmployesPourMetier() {
  const metier = metierInput.value;
  const dateCible = formatDateLocale(dateCourante);

  const list = (employesParMetier[metier] || []).filter(e => {
    const fin = planning.finEmploye?.[metier]?.[e];
    return !fin || fin > dateCible;
  });

  chargerListe(employeSelect, list);
}

function chargerChantiers() {
  const dateCible = formatDateLocale(dateCourante);

  const list = chantiersDisponibles.filter(c => {
    const fin = planning.finChantier?.[cleFirebase(c)];
    return !fin || fin > dateCible;
  });

  chargerListe(chantierSelect, list);
}

// === OUTIL CHARGER LISTE ===
function chargerListe(select, data) {
  select.innerHTML = '<option value="">-- Sélectionner --</option>';
  data.forEach(x => {
    const o = document.createElement("option");
    o.value = x;
    o.textContent = x;
    select.appendChild(o);
  });
}

metierInput.addEventListener("change", chargerEmployesPourMetier);

// === AJOUT EMPLOYÉ ===
ajouterEmployeBtn.addEventListener("click", async () => {
  const metier = metierInput.value;
  const nom = nouvelEmployeInput.value.trim();
  if (!metier || !nom) return alert("Remplis tous les champs !");
  if (!employesParMetier[metier]) employesParMetier[metier] = [];
  if (employesParMetier[metier].includes(nom)) return alert("Déjà existant !");
  employesParMetier[metier].push(nom);
  await set(ref(db, `employes/${metier}`), employesParMetier[metier]);
  // Date d'arrivée : dans l'admin, il n'apparaît pas dans les mois d'avant (même principe que finEmploye).
  // Firebase refuse certains caractères dans une clé : dans ce cas, l'admin se sert de son premier jour planifié.
  if (!/[.$#\[\]\/]/.test(nom)) {
    const dateDebut = formatDateLocale(new Date());
    await enregistrerPlanning({[`debutEmploye/${metier}/${nom}`]: dateDebut},
      `a ajouté ${nom} au planning à partir du ${jourLong(dateDebut)}.`);
  }
  nouvelEmployeInput.value = "";
  chargerEmployesPourMetier();
});

// === SUPPRESSION EMPLOYÉ (AVEC DATE DE FIN) ===
supprimerEmployeBtn.addEventListener("click", async () => {
  const metier = metierInput.value;
  const nom = employeSelect.value;
  if (!nom) return alert("Sélectionne un employé à supprimer !");

  const dateFin = formatDateLocale(new Date());

  if (!await enregistrerPlanning({[`finEmploye/${metier}/${nom}`]: dateFin},
    `a retiré ${nom} du planning à partir du ${jourLong(dateFin)}.`)) return;

  chargerEmployesPourMetier();
  alert(`ℹ️ ${nom} ne s'affichera plus après le ${dateFin}`);
  majDateEtTableau();
});

// === AJOUT CHANTIER ===
ajouterChantierBtn.addEventListener("click", async () => {
  const nom = nouveauChantierInput.value.trim();
  if (!nom) return alert("Entre un nom !");
  if (chantiersDisponibles.includes(nom)) return alert("Existe déjà !");
  chantiersDisponibles.push(nom);

  chantiersDisponibles.sort((a, b) => {
    const numA = parseInt(a.match(/AF\s*\d{2}\/(\d+)/)?.[1] || 99999);
    const numB = parseInt(b.match(/AF\s*\d{2}\/(\d+)/)?.[1] || 99999);
    return numA - numB;
  });

  await set(ref(db, "chantiers"), chantiersDisponibles);
  nouveauChantierInput.value = "";
  chargerChantiers();
});

// === SUPPRESSION CHANTIER DE LA LISTE (DATE DE FIN) ===
// Le chantier reste dans la base ("chantiers"), les plannings et les feuilles d'heures :
// il disparaît seulement de la liste déroulante à partir d'aujourd'hui.
supprimerChantierBtn.addEventListener("click", async () => {
  const nom = chantierSelect.value;
  if (!nom) return alert("Sélectionne un chantier !");

  const dateFin = formatDateLocale(new Date());

  if (!await enregistrerPlanning({[`finChantier/${cleFirebase(nom)}`]: dateFin},
    `a retiré le chantier « ${nom} » à partir du ${jourLong(dateFin)}.`)) return;

  chargerChantiers();
  alert(`ℹ️ Le chantier "${nom}" ne sera plus proposé après le ${dateFin}`);
  majDateEtTableau();
});

// === AJOUT AFFECTATION (MULTI) ===
document.getElementById("ajouter").addEventListener("click", async () => {
  const date = dateInput.value;
  const metier = metierInput.value;
  const employe = employeSelect.value;
  const chantier = chantierSelect.value;

  if (!date || !metier || !employe || !chantier)
    return alert("Remplis tous les champs !");

  const actuel = planning[date]?.[metier]?.[employe];
  const liste = Array.isArray(actuel) ? actuel : [];
  if (liste.includes(chantier)) return;
  if (!await enregistrerPlanning({[`${date}/${metier}/${employe}`]: [...liste, chantier]},
    `a affecté ${employe} au chantier « ${chantier} » le ${jourLong(date)}.`)) return;

  majDateEtTableau();
});

// === SUPPRIMER CHANTIER POUR 1 JOUR ===
supprimerChantierJourBtn.addEventListener("click", async () => {
  const date = dateInput.value;
  const metier = metierInput.value;
  const employe = employeSelect.value;
  const chantier = chantierSelect.value;

  const ch = planning[date]?.[metier]?.[employe];
  if (!Array.isArray(ch) || !ch.includes(chantier)) return alert("Aucune affectation !");
  const reste = ch.filter(x => x !== chantier);
  if (!await enregistrerPlanning({[`${date}/${metier}/${employe}`]: reste.length ? reste : null},
    `a retiré ${employe} du chantier « ${chantier} » le ${jourLong(date)}.`)) return;

  alert("🗑️ Chantier retiré !");
  majDateEtTableau();
});

// Une seule entrée par période, sans consigner le motif médical.
async function absence(statut) {
  const date = dateInput.value;
  const metier = metierInput.value;
  const employe = employeSelect.value;
  if (!date || !metier || !employe) return alert("Sélectionne une date, un métier et un employé.");
  const nb = Number(prompt("Nombre de jours ?", "1"));
  if (!Number.isSafeInteger(nb) || nb < 1) return;
  const changements = {};
  const d = new Date(date + "T12:00:00");
  for (let i = 0; i < nb; i++) {
    const j = formatDateLocale(d);
    if (planning[j]?.[metier]?.[employe] !== statut) changements[`${j}/${metier}/${employe}`] = statut;
    d.setDate(d.getDate()+1);
  }
  if (!Object.keys(changements).length) return;
  d.setDate(d.getDate()-1);
  const periode = nb === 1 ? "le " + jourLong(date) : `du ${jourLong(date)} au ${jourLong(formatDateLocale(d))}`;
  await enregistrerPlanning(changements, `a enregistré une absence pour ${employe} ${periode}.`);
}
ajouterCongeBtn.addEventListener("click", () => absence("CONGÉ 🌴"));
ajouterMaladieBtn.addEventListener("click", () => absence("ARRÊT 🚑"));

// === COPIER LA VEILLE POUR UN CORPS D'ÉTAT SPECIFIQUE (NOUVELLE FONCTIONNALITÉ) ===
copierVeilleBtn.addEventListener("click", async () => {
  const dateCibleStr = dateInput.value;
  const metier = metierInput.value;

  if (!dateCibleStr) {
    return alert("⚠️ Choisis d'abord une date cible dans le formulaire !");
  }

  // Calculer la veille de la date sélectionnée
  const dateCible = new Date(dateCibleStr);
  const dateVeille = new Date(dateCible);
  dateVeille.setDate(dateCible.getDate() - 1);

  const veilleIso = formatDateLocale(dateVeille);
  const cibleIso = formatDateLocale(dateCible);

  // Récupérer le planning de la veille pour le métier choisi
  const planningVeilleMetier = planning[veilleIso]?.[metier];

  if (!planningVeilleMetier || Object.keys(planningVeilleMetier).length === 0) {
    return alert(`ℹ️ Aucune affectation trouvée le ${veilleIso} pour le corps d'état "${metier.toUpperCase()}".`);
  }

  // Confirmer la copie
  const confirmation = confirm(`📋 Voulez-vous copier le planning du ${veilleIso} vers le ${cibleIso} pour le corps d'état "${metier.toUpperCase()}" ?`);
  if (!confirmation) return;

  if (JSON.stringify(planning[cibleIso]?.[metier]) === JSON.stringify(planningVeilleMetier)) return;
  if (!await enregistrerPlanning({[`${cibleIso}/${metier}`]: planningVeilleMetier},
    `a copié le planning ${metier} du ${jourLong(veilleIso)} vers le ${jourLong(cibleIso)}.`)) return;

  alert(`✅ Planning du corps d'état "${metier.toUpperCase()}" copié avec succès !`);
  majDateEtTableau();
});

// === TABLEAU PLANNING ===
function genererTableauPlanning(dateCible) {
  const dateStr = formatDateLocale(dateCible);
  planningTable.innerHTML = "";

  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");

  // 🔥 Étape 1 : construire une liste ACTIVE et COMPACTE
  let actifs = {};
  Object.keys(employesParMetier).forEach(m => {
    actifs[m] = (employesParMetier[m] || []).filter(nom => {
      const fin = planning.finEmploye?.[m]?.[nom];
      return !fin || fin > dateStr;
    });
  });

  // === EN-TÊTES ===
  const trH = document.createElement("tr");
  Object.keys(actifs).forEach(m => {
    const th = document.createElement("th");
    th.textContent = m.toUpperCase();
    trH.appendChild(th);
  });
  thead.appendChild(trH);

  // === Nombre de lignes basé sur la LISTE ACTIVE ===
  const nb = Math.max(...Object.values(actifs).map(L => L.length));

  // === LIGNES ===
  for (let i = 0; i < nb; i++) {
    const tr = document.createElement("tr");

    Object.keys(actifs).forEach(m => {
      const td = document.createElement("td");
      const e = actifs[m][i]; // 🔥 COMPACT, SANS TROU

      if (!e) {
        tr.appendChild(td);
        return;
      }

      const ch = planning[dateStr]?.[m]?.[e];

      if (!ch) {
        td.textContent = e;
      } else {
        td.classList.add("checked");

        if (Array.isArray(ch)) {
          td.innerHTML = `<strong>${e}</strong><br>${ch.join("<br>")}`;
        } else if (typeof ch === "string" && ch.includes("CONGÉ")) {
          td.classList.add("conge");
          td.innerHTML = `<strong>${e}</strong><br>CONGÉ 🌴`;
        } else if (typeof ch === "string" && ch.includes("ARRÊT")) {
          td.classList.add("maladie");
          td.innerHTML = `<strong>${e}</strong><br>ARRÊT 🚑`;
        }
      }

      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  }

  table.appendChild(thead);
  table.appendChild(tbody);
  planningTable.appendChild(table);
}


// === NAVIGATION ===
nextJourBtn.addEventListener("click", () => {
  dateCourante.setDate(dateCourante.getDate() + 1);
  majDateEtTableau();
});
prevJourBtn.addEventListener("click", () => {
  dateCourante.setDate(dateCourante.getDate() - 1);
  majDateEtTableau();
});

// === IMPRIMER / EXPORT PDF ===
document.getElementById("exportPDF").addEventListener("click", () => {
  localStorage.setItem("planningHTML", document.querySelector(".planning-container").innerHTML);
  localStorage.setItem("planningDate", dateAffichee.textContent);

  const dateISO = dateCourante.toISOString().split("T")[0];
  localStorage.setItem("planningDateISO", dateISO);

  window.open("print.html", "_blank");
});

// === FIREBASE SYNC ===
onValue(ref(db, "planning"), s => {
  planning = s.val() || {};
  majDateEtTableau();
});

// === INIT ===
await chargerDepuisFirebase();
chargerEmployesPourMetier();
chargerChantiers();
majDateEtTableau();

retourBtn.addEventListener("click", () => (window.location.href = "index.html"));