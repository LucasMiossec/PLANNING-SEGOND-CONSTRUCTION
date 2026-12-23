
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getDatabase, ref, onValue, set, get, push, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

// Contrôle de navigation provisoire : ne sécurise PAS la base Firebase.
const sessionPIN = (() => {
  try { return JSON.parse(sessionStorage.getItem("segond_pin_session") || "null"); }
  catch { return null; }
})();
if (!sessionPIN?.metier || !sessionPIN?.employe) {
  window.location.replace("connexion-employe.html");
  throw new Error("Connexion employé requise");
}

// ================= FIREBASE =================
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

// ================= DOM =================
const tbody = document.getElementById("tbody");
const totalH = document.getElementById("total-h");
const weekInput = document.getElementById("week-date");
const prevBtn = document.getElementById("prev-week");
const nextBtn = document.getElementById("next-week");
const metierSelect = document.getElementById("metier");
const employeSelect = document.getElementById("employe");

let employesParMetier = {};
let chantiersDisponibles = [];
let planningGlobal = {}; // Stocke planning + dates de fin (finEmploye & finChantier)
let dateCourante = new Date();
const jours = ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];

// ================= SYNC INITIALE FIREBASE =================
onValue(ref(db, "planning"), snap => {
  planningGlobal = snap.val() || {};
  chargerEmployes();
  rafraichirSelectsChantiers();
});
onValue(ref(db, "chantiers"), snap => {
  chantiersDisponibles = Object.values(snap.val() || {});
  rafraichirSelectsChantiers();
});
onValue(ref(db, "employes"), snap => {
  employesParMetier = snap.val() || {};
  chargerEmployes();
});

// ================= CHARGER EMPLOYÉS =================
function chargerEmployes() {
  const metier = sessionPIN.metier;
  const dateAujourdhui = dateCourante.toISOString().split('T')[0];

  const employeActuel = employeSelect.value;
  employeSelect.innerHTML = `<option value="">-- Employé --</option>`;

  if (metier && employesParMetier[metier]) {
    let list = Array.isArray(employesParMetier[metier]) 
      ? employesParMetier[metier] 
      : Object.values(employesParMetier[metier]);

    const actifs = list.filter(e => {
      const dateFin = planningGlobal.finEmploye?.[metier]?.[e];
      return !dateFin || dateFin > dateAujourdhui;
    });

    const uniques = [...new Set(actifs)];

    uniques.sort().forEach(e => {
      if (e && e.trim() !== "") {
        const opt = document.createElement("option");
        opt.value = e;
        opt.textContent = e;
        employeSelect.appendChild(opt);
      }
    });
  }

  employeSelect.value = sessionPIN.employe;
  metierSelect.value = sessionPIN.metier;
}

// ================= SAUVEGARDE ET CHARGEMENT =================

async function sauvegarderDonnees(jour, action) {
  const emp = sessionPIN.employe;
  const lundi = getLundi(dateCourante).toISOString().split('T')[0];
  if (!emp || emp === "" || emp === "-- Employé --") return;

  const lignes = [];
  document.querySelectorAll("#tbody tr").forEach(tr => {
    lignes.push({
      jour: tr.dataset.jour,
      date: tr.querySelector(".date-cell")?.textContent || "",
      chantier: tr.querySelector(".chantier").value,
      heures: tr.querySelector(".h").value,
      commentaire: tr.querySelector(".comm-input")?.value || ""
    });
  });
  const date = getLundi(dateCourante);
  date.setDate(date.getDate() + jours.indexOf(jour));
  const iso = [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
  try {
    await set(ref(db, `feuilles_heures/${lundi}/${emp}`), lignes);
  } catch (err) {
    console.error(err);
    alert("La feuille d’heures n’a pas été enregistrée. Vérifiez la connexion puis réessayez.");
    return;
  }
  await journaliser(db, "employe", emp, `${action} sur sa feuille d’heures pour le ${jourLong(iso)}.`);

}

let requeteSemaine = 0;
async function chargerDonneesEmploye() {
  const requete = ++requeteSemaine;
  tbody.replaceChildren();
  calculerTotal();
  document.querySelectorAll(".btn-day").forEach(b => b.disabled = true);
  const emp = sessionPIN.employe;
  const lundiDate = getLundi(dateCourante);
  const lundiKey = lundiDate.toISOString().split('T')[0];
  
  if (!emp || emp === "" || emp === "-- Employé --") {
    tbody.innerHTML = "";
    totalH.textContent = "0";
    return;
  }

  let snapshot;
  try {
    snapshot = await get(ref(db, `feuilles_heures/${lundiKey}/${emp}`));
  } catch (err) {
    if (requete === requeteSemaine) alert("Chargement impossible. Vérifiez votre connexion et rechargez la page.");
    return;
  }
  if (requete !== requeteSemaine) return;
  document.querySelectorAll(".btn-day").forEach(b => b.disabled = false);
  const data = snapshot.val();
  
  tbody.innerHTML = "";
  // Les anciennes feuilles contiennent aussi des lignes de week-end à zéro.
  const lignes = (data || []).filter(ln => ln && (
    !["Samedi", "Dimanche"].includes(ln.jour) ||
    Number(ln.heures ?? 0) !== 0 || ln.chantier || ln.commentaire
  ));
  if (lignes.length > 0) {
    lignes.forEach(ln => restaurerLigne(ln));
  } else {
    jours.slice(0, 5).forEach((j, i) => {
      const d = new Date(lundiDate);
      d.setDate(lundiDate.getDate() + i);
      ajouterLigne(j, d);
    });
  }
  calculerTotal();
}

// ================= LOGIQUE DU TABLEAU =================

function ajouterLigne(jourNom, dateJour, initData = null) {
  const tr = document.createElement("tr");
  tr.dataset.jour = jourNom;
  
  let dateStr = (dateJour instanceof Date) ? dateJour.toLocaleDateString("fr-FR") : dateJour;

  tr.innerHTML = `
    <td class="jour-label">
      <strong>${jourNom}</strong><br>
      <small class="date-cell">${dateStr}</small>
    </td>
    <td data-label="Chantier :"><select class="chantier"></select></td>
    <td data-label="Heures :"><input type="number" class="h" value="${initData?.heures || 0}" step="0.5" inputmode="decimal"></td>
    <td data-label="Note :"><input type="text" class="comm-input" placeholder="..." value="${initData?.commentaire || ""}"></td>
    <td><button class="del">❌</button></td>
  `;
  
  const sel = tr.querySelector(".chantier");
  // Transmet la valeur initiale pour la conserver si le chantier a été supprimé
  remplirChantiers(sel, initData?.chantier || "");

  tr.querySelectorAll("input, select").forEach(el => {
    el.addEventListener("change", () => { calculerTotal();
      const champ = el.matches(".h") ? "les heures" : el.matches(".chantier") ? "le chantier" : "le commentaire";
      sauvegarderDonnees(jourNom, "a modifié " + champ); });
  });
  
  tr.querySelector(".del").addEventListener("click", () => { 
    if(confirm("Supprimer cette ligne ?")) {
      tr.remove(); 
      calculerTotal(); 
      sauvegarderDonnees(jourNom, "a supprimé une ligne"); 
    }
  });
  
  const newIndex = jours.indexOf(jourNom);
  const existingRows = Array.from(tbody.querySelectorAll("tr"));
  let inserted = false;
  for (let row of existingRows) {
    if (jours.indexOf(row.dataset.jour) > newIndex) {
      tbody.insertBefore(tr, row);
      inserted = true;
      break;
    }
  }
  if (!inserted) tbody.appendChild(tr);
}

function restaurerLigne(ln) {
    ajouterLigne(ln.jour, ln.date, ln);
}

// ================= OUTILS =================

function getLundi(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const res = new Date(d.setDate(diff));
  res.setHours(0,0,0,0);
  return res;
}

// Remplissage avec filtrage des chantiers terminés + conservation de l'option déjà sélectionnée
function remplirChantiers(select, valeurActuelle = "") {
  const dateCible = dateCourante.toISOString().split('T')[0];
  const val = valeurActuelle || select.value;

  select.innerHTML = `<option value="">-- Chantier --</option>`;

  // 1. Filtrer les chantiers encore actifs pour la date de la semaine
  const chantiersActifs = chantiersDisponibles.filter(c => {
    const fin = planningGlobal.finChantier?.[c];
    return !fin || fin > dateCible;
  });

  // 2. Si un ancien chantier était déjà sélectionné sur cette ligne, l'inclure dans la liste
  if (val && !chantiersActifs.includes(val)) {
    chantiersActifs.push(val);
  }

  chantiersActifs.sort().forEach(c => {
    const opt = document.createElement("option");
    opt.value = c; 
    opt.textContent = c;
    select.appendChild(opt);
  });

  select.value = val;
}

function rafraichirSelectsChantiers() {
    document.querySelectorAll(".chantier").forEach(sel => {
        remplirChantiers(sel);
    });
}

function calculerTotal() {
  let total = 0;
  document.querySelectorAll(".h").forEach(i => total += parseFloat(i.value) || 0);
  totalH.textContent = total;
}

// ================= ÉVÉNEMENTS =================

metierSelect.onchange = () => { 
    chargerEmployes(); 
    chargerDonneesEmploye(); 
};

employeSelect.onchange = () => { 
    chargerDonneesEmploye(); 
};

prevBtn.onclick = () => { 
  dateCourante.setDate(dateCourante.getDate() - 7); 
  weekInput.value = dateCourante.toISOString().split('T')[0]; 
  chargerDonneesEmploye(); 
};

nextBtn.onclick = () => { 
  dateCourante.setDate(dateCourante.getDate() + 7); 
  weekInput.value = dateCourante.toISOString().split('T')[0]; 
  chargerDonneesEmploye(); 
};

weekInput.onchange = () => { 
  dateCourante = new Date(weekInput.value); 
  chargerDonneesEmploye(); 
};

document.querySelectorAll(".btn-day").forEach(btn => {
  btn.onclick = () => {
    const jourNom = btn.getAttribute("data-day");
    const lundi = getLundi(dateCourante);
    const indexJour = jours.indexOf(jourNom);
    const dateCible = new Date(lundi);
    dateCible.setDate(lundi.getDate() + indexJour);
    ajouterLigne(jourNom, dateCible);
    sauvegarderDonnees(jourNom, "a ajouté une ligne");
  };
});

// ================= EXPORT PDF =================

document.getElementById("btn-pdf").onclick = () => {
  const employe = employeSelect.value || "Employé";
  const dateLundi = getLundi(dateCourante).toLocaleDateString("fr-FR");

  let tableHTML = "";
  document.querySelectorAll("#tbody tr").forEach(tr => {
    const jour = tr.querySelector(".jour-label")?.innerText || "";
    const chantierSel = tr.querySelector(".chantier");
    const chantier = chantierSel.options[chantierSel.selectedIndex]?.text || "";
    const heures = tr.querySelector(".h").value || "0";
    const obs = tr.querySelector(".comm-input").value || "";

    if(heures !== "0" || (chantier !== "" && chantier !== "-- Chantier --")) {
        tableHTML += `
          <tr>
            <td style="border:1px solid #000; padding:8px;">${jour.replace('\n', '<br>')}</td>
            <td style="border:1px solid #000; padding:8px;">${chantier}</td>
            <td style="border:1px solid #000; padding:8px; text-align:center;"><b>${heures}</b></td>
            <td style="border:1px solid #000; padding:8px; font-size:11px;">${obs}</td>
          </tr>
        `;
    }
  });

  const finalHTML = `
    <div style="width:100%; font-family:Arial; padding:10px;">
      <div style="text-align:center; border-bottom:3px solid #b60000; margin-bottom:20px; padding-bottom:10px;">
        <h1 style="color:#b60000; margin:0;">SEGOND CONSTRUCTION</h1>
        <h2 style="margin:5px 0;">FEUILLE D'HEURES HEBDOMADAIRE</h2>
      </div>
      <p><b>EMPLOYÉ :</b> ${employe.toUpperCase()} | <b>SEMAINE DU :</b> ${dateLundi}</p>
      <table style="width:100%; border-collapse:collapse; margin-top:10px;">
        <thead>
          <tr style="background:#b60000; color:#fff;">
            <th style="border:1px solid #000; padding:10px; width:20%;">JOUR</th>
            <th style="border:1px solid #000; padding:10px; width:30%;">CHANTIER</th>
            <th style="border:1px solid #000; padding:10px; width:10%;">H</th>
            <th style="border:1px solid #000; padding:10px; width:40%;">OBSERVATIONS</th>
          </tr>
        </thead>
        <tbody>${tableHTML}</tbody>
      </table>
      <h3 style="text-align:right; color:#b60000; margin-top:20px;">TOTAL : ${totalH.textContent} H</h3>
    </div>
  `;

  localStorage.setItem("planningHTML", finalHTML);
  localStorage.setItem("planningDate", `Heures_${employe}_${dateLundi}`);
  window.open("print.html", "_blank");
};

// Identité verrouillée à la connexion (contrôle UI uniquement).
metierSelect.value = sessionPIN.metier;
metierSelect.disabled = true;
employeSelect.disabled = true;
const titreIdentite = document.createElement("p");
titreIdentite.textContent = `👷 ${sessionPIN.employe} — ${sessionPIN.metier}`;
titreIdentite.style.cssText = "font-weight:bold;text-align:center;";
document.querySelector(".filters")?.prepend(titreIdentite);
// Initialisation
weekInput.value = dateCourante.toISOString().split("T")[0];
chargerDonneesEmploye();


// À appeler après confirmation de l'écriture métier.
async function journaliser(db, role, auteur, action) {
  try {
    await push(ref(db, "historique"), { role, auteur, action, horodatage: serverTimestamp() });
  } catch (err) {
    console.error("Historique indisponible", err);
    alert("Modification enregistrée, mais l’ajout à l’historique a échoué. Prévenez la direction.");
  }
}

function jourLong(date) {
  // Les dates métier sont calendaires, indépendantes du fuseau de l'appareil.
  const d = new Date(date + "T12:00:00Z");
  return d.toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
}
