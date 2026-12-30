// ================= CHOIX DIRECT DU MOIS (admin) =================
// Un clic sur le nom du mois ouvre un petit calendrier : l'année en haut, les 12 mois dessous.
const MOIS = Array.from({ length: 12 }, (_, m) => new Date(2024, m, 1).toLocaleDateString("fr-FR", { month: "long" }));

export function choixMois(bouton, lire, choisir) {
  let boite = null, annee = 0;
  const majuscule = s => s[0].toUpperCase() + s.slice(1);

  const fermer = retour => {
    if (!boite) return;
    boite.remove(); boite = null;
    bouton.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", dehors); document.removeEventListener("keydown", clavier);
    if (retour) bouton.focus();
  };
  const dehors = e => { if (!boite.contains(e.target) && !bouton.contains(e.target)) fermer(false); };
  const clavier = e => {
    if (e.key === "Escape") { e.preventDefault(); return fermer(true); }
    const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key], cases = [...boite.querySelectorAll("[data-mois]")], i = cases.indexOf(document.activeElement);
    if (pas && i >= 0) { e.preventDefault(); cases[i + pas]?.focus(); }
  };
  const aller = (a, m) => { fermer(true); choisir(a, m); };

  function dessiner() {
    const vu = lire(), jour = new Date();
    boite.querySelector("strong").textContent = annee;
    boite.querySelectorAll("[data-mois]").forEach((b, m) => {
      const actif = annee === vu.getFullYear() && m === vu.getMonth();
      b.classList.toggle("active", actif); b.setAttribute("aria-pressed", actif);
      b.classList.toggle("ce-mois", annee === jour.getFullYear() && m === jour.getMonth());
    });
  }

  function ouvrir() {
    annee = lire().getFullYear();
    boite = document.createElement("div");
    boite.className = "mois-boite"; boite.setAttribute("role", "dialog"); boite.setAttribute("aria-label", "Choisir un mois");
    boite.innerHTML = `<div class="mois-annee"><button type="button" data-an="-1" aria-label="Année précédente">‹</button><strong aria-live="polite"></strong><button type="button" data-an="1" aria-label="Année suivante">›</button></div>
      <div class="mois-grille">${MOIS.map((n, m) => `<button type="button" data-mois="${m}">${majuscule(n)}</button>`).join("")}</div>
      <button type="button" class="mois-actuel">Revenir au mois en cours</button>`;
    boite.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.an) { annee += +b.dataset.an; return dessiner(); }
      if (b.dataset.mois) return aller(annee, +b.dataset.mois);
      aller(new Date().getFullYear(), new Date().getMonth());
    });
    bouton.parentElement.appendChild(boite); bouton.setAttribute("aria-expanded", "true");
    dessiner(); (boite.querySelector(".active") || boite.querySelector("[data-mois]")).focus();
    document.addEventListener("pointerdown", dehors); document.addEventListener("keydown", clavier);
  }

  bouton.setAttribute("aria-haspopup", "dialog"); bouton.setAttribute("aria-expanded", "false");
  bouton.addEventListener("click", () => boite ? fermer(true) : ouvrir());
}
