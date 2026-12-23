import { ref, push, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

// À appeler après confirmation de l'écriture métier.
export async function journaliser(db, role, auteur, action) {
  try {
    await push(ref(db, "historique"), { role, auteur, action, horodatage: serverTimestamp() });
  } catch (err) {
    console.error("Historique indisponible", err);
    alert("Modification enregistrée, mais l’ajout à l’historique a échoué. Prévenez la direction.");
  }
}

export function jourLong(date) {
  // Les dates métier sont calendaires, indépendantes du fuseau de l'appareil.
  const d = new Date(date + "T12:00:00Z");
  return d.toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
}
