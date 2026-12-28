import { ref, get } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { db, connecterAvecPin } from "./session-employe.js";
// Page à ouvrir après la connexion : bon d'intervention ou feuille d'heures.
const suite = new URLSearchParams(location.search).get("suite") === "bi" ? "bon-intervention.html" : "feuille-heures.html";
const REFUS = {
  "incorrect": "Code PIN incorrect.",
  "bloque": "Trop d'essais. Réessaie dans une heure ou demande à la direction de te débloquer.",
  "non-configure": "Connexion refusée : code PIN non configuré. Contacte la direction."
};
const metier = document.getElementById("metier");
const employe = document.getElementById("employe");
const code = document.getElementById("code");
const message = document.getElementById("message");
const form = document.getElementById("connexion-form");
const bouton = document.getElementById("btn-connexion");
let employes = {}, planning = {};
function nomDe(e) { return typeof e === "string" ? e.trim() : String(e?.nom || e?.name || e?.prenom || "").trim(); }
function option(select, value, label) { const o = document.createElement("option"); o.value=value; o.textContent=label; select.append(o); }
function actualiserEmployes() {
  employe.replaceChildren(); option(employe,"","-- Sélectionner mon prénom --");
  const groupe=employes[metier.value] || {};
  const aujourdHui = new Date();
  const jour = `${aujourdHui.getFullYear()}-${String(aujourdHui.getMonth()+1).padStart(2,"0")}-${String(aujourdHui.getDate()).padStart(2,"0")}`;
  [...new Set(Object.values(groupe).map(nomDe).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr")).forEach(n=>{
    const fin=planning.finEmploye?.[metier.value]?.[n] || planning.finEmploye?.[n];
    if(!fin || fin >= jour) option(employe,n,n);
  });
  employe.disabled=!metier.value;
}
try {
  const [liste, plan] = await Promise.all([get(ref(db, "employes")), get(ref(db, "planning"))]);
  employes=liste.val() || {}; planning=plan.val() || {};
  Object.keys(employes).sort((a,b)=>a.localeCompare(b,"fr")).forEach(m=>option(metier,m,m));
  const preMetier=sessionStorage.getItem("employe_metier_selectionne") || localStorage.getItem("metier") || "";
  const preNom=sessionStorage.getItem("employe_nom_selectionne") || localStorage.getItem("employe") || "";
  if(employes[preMetier]) metier.value=preMetier;
  actualiserEmployes();
  if([...employe.options].some(o=>o.value===preNom)) employe.value=preNom;
} catch(e) { message.textContent="Impossible de charger les salariés : "+e.message; }
metier.addEventListener("change",actualiserEmployes);
code.addEventListener("input",()=>{code.value=code.value.replace(/\D/g,"").slice(0,4);});
form.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!metier.value || !employe.value || !/^\d{4}$/.test(code.value)) {message.textContent="Sélectionne ton métier, ton prénom et un PIN à 4 chiffres.";return;}
  bouton.disabled=true; message.textContent="Vérification...";
  try {
    const resultat=await connecterAvecPin(metier.value,employe.value,code.value);
    if(resultat!=="ok") {message.textContent=REFUS[resultat];return;}
    window.location.replace(suite);
  } catch(err) {message.textContent="Erreur de connexion : "+err.message;}
  finally {bouton.disabled=false;}
});
