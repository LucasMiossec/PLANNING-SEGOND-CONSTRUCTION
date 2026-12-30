/* SEGOND : mode jour / nuit, icônes et animations. N'agit que sur l'apparence. */
(() => {
  const racine = document.documentElement, CLE = "segond_theme", calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lire = (s, k) => { try { return s.getItem(k); } catch { return null; } };
  const ecrire = (s, k, v) => { try { s.setItem(k, v); } catch {} };
  racine.dataset.theme = lire(localStorage, CLE) === "jour" ? "jour" : "nuit";
  const page = location.pathname.split("/").pop().replace(/\.html$/, "") || "index";
  if (["index", "connexion", "connexion-employe"].includes(page)) racine.classList.add("anime");
  // Animation du logo : après la connexion pour la page cadres, après un clic sur « Console Admin » pour l'admin.
  const LANCE = "segond_lance", oublier = () => { try { sessionStorage.removeItem(LANCE); } catch {} };
  const attendu = { admin: "1", cadres: "cadres" }[page], demande = lire(sessionStorage, LANCE);
  if (page === "connexion" && demande !== "1") ecrire(sessionStorage, LANCE, "cadres");
  const lance = !!attendu && !calme && demande === attendu;
  if (page === "index" || (attendu && !lance)) oublier();
  if (lance) racine.classList.add("rideau");
  // Menu de l'admin déroulé dès le départ sur grand écran, puis comme l'utilisateur l'a laissé.
  const deroule = () => innerWidth >= 900 && (lire(localStorage, "segond_menu") || (innerWidth >= 1200 ? "ouvert" : "replie")) === "ouvert";
  if (["admin", "cadres"].includes(page) && deroule()) racine.classList.add("menu-ouvert");
  function ouvrir() {
    const r = document.querySelector(".menu-logo").getBoundingClientRect();
    racine.style.setProperty("--lx", r.left + r.width / 2 + "px"); racine.style.setProperty("--ly", r.top + r.height / 2 + "px");
    racine.style.setProperty("--ls", r.width / Math.min(320, innerWidth * .68));
    oublier(); racine.classList.replace("rideau", "ouverture");
    setTimeout(() => racine.classList.remove("ouverture"), 3300);
  }

  const P = {"g": "M15 5l-7 7 7 7", "d": "M9 5l7 7-7 7", "print": "M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z", "plus": "M12 5v14M5 12h14", "moins": "M5 12h14", "x": "M6 6l12 12M18 6L6 18", "heures": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2", "bi": "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5", "plan": "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", "admin": "M4 20h16M7 16v-5M12 16V6M17 16V9", "cle": "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3", "histo": "M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2", "casque": "M4 17h16M6 17v-2a6 6 0 0 1 12 0v2M10 9.4V6h4v3.4M3 20h18", "malle": "M4 8h16v12H4zM9 8V5h6v3M4 13h16", "coche": "M5 12.5l4.5 4.5L19 7.5", "copie": "M8 8h12v12H8zM4 16V4h12", "corb": "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5", "recharge": "M20 12a8 8 0 1 1-2.5-5.8M20 4v4h-4", "soleil": "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.600L5 19", "soin": "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z", "des": "M4 4h16v16H4zM8.500 8.500v.01M15.500 8.500v.01M12 12v.01M8.500 15.500v.01M15.500 15.500v.01", "disque": "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6", "sortie": "M10 4H5v16h5M15 8l4 4-4 4M19 12H9"};
  const E = { "⬅": "g", "◀": "g", "←": "g", "➡": "d", "▶": "d", "👷": "casque", "👨‍💼": "malle", "📊": "admin", "📋": "copie", "➕": "plus", "🗑": "corb", "✅": "plan", "🌴": "soleil", "🚑": "soin", "🖨": "print", "🔒": "cle", "🔐": "cle", "📝": "heures", "🧾": "bi", "📄": "print", "❌": "x", "🔄": "recharge", "💾": "disque", "🎲": "des", "🕘": "histo", "📅": "", "📌": "", "👤": "", "🟩": "", "🟨": "", "⬜": "" };
  const RE = new RegExp("(" + Object.keys(E).join("|") + ")\\uFE0F?", "gu");
  const NOMS = { g: "Précédent", d: "Suivant", plus: "Ajouter", corb: "Supprimer", x: "Supprimer la ligne", recharge: "Actualiser" };
  const ZONES = "button,.btn-back,h1,h2,h3,label,.badge,.total-badge,.emp-name small,td.conge,td.maladie,.planning td,.connexion-card .infos p";
  function nettoyer(el) {
    if (el.id === "jour-nuit") return;
    const bouton = el.matches("button,.btn-back"); let nom = null, fin = false;
    const textes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = textes.nextNode());) {
      if (!n.data.match(RE) || (!bouton && n.parentElement.closest("button"))) continue;
      const m = [...n.data.matchAll(RE)];
      if (nom === null) { nom = E[m[0][1]]; fin = n.data.trim().search(RE) > 0; }
      n.data = n.data.replace(RE, "").replace(/ {2,}/g, " ").replace(/ \)/g, ")");
    }
    if (!bouton || !nom) return;
    const seul = !el.textContent.trim();
    el.style.setProperty("--ic", `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='${P[nom]}'/></svg>`)}")`);
    el.classList.add("ic"); el.classList.toggle("ic-fin", fin && !seul); el.classList.toggle("ic-seul", seul);
    if (seul && !el.getAttribute("aria-label")) el.setAttribute("aria-label", el.title || NOMS[nom] || "");
  }
  const passer = n => {
    if (n.nodeType === 3) n = n.parentElement;
    if (!n || n.nodeType !== 1) return;
    const z = n.closest(ZONES); if (z) nettoyer(z);
    n.querySelectorAll(ZONES).forEach(nettoyer);
  };

  function curseur() {
    const b = document.createElement("button"); b.type = "button"; b.id = "jour-nuit"; b.setAttribute("role", "switch"); b.setAttribute("aria-label", "Mode nuit");
    b.innerHTML = `<i></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.700l1.4-1.4"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.500z"/></svg>`;
    const etat = () => b.setAttribute("aria-checked", String(racine.dataset.theme === "nuit"));
    b.addEventListener("click", () => {
      racine.classList.add("bascule"); setTimeout(() => racine.classList.remove("bascule"), 450);
      racine.dataset.theme = racine.dataset.theme === "nuit" ? "jour" : "nuit"; ecrire(localStorage, CLE, racine.dataset.theme); etat();
    });
    addEventListener("storage", e => { if (e.key === CLE && e.newValue) { racine.dataset.theme = e.newValue === "nuit" ? "nuit" : "jour"; etat(); } });
    etat(); document.body.appendChild(b);
  }
  // Onde qui part du doigt ou de la souris quand on appuie sur un bouton.
  addEventListener("pointerdown", e => {
    const b = e.target.closest?.("button"); if (!b || b.disabled || calme || b.id === "jour-nuit" || !b.animate) return;
    const r = b.getBoundingClientRect(); b.style.setProperty("--x", e.clientX - r.left + "px"); b.style.setProperty("--y", e.clientY - r.top + "px");
    try { b.animate([{ transform: "scale(0)", opacity: .32 }, { transform: `scale(${Math.hypot(r.width, r.height) / 9})`, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.2,.7,.3,1)", pseudoElement: "::after" }); } catch {}
  }, { passive: true });

  // Pastille brillante qui glisse sous l'onglet ouvert (page admin).
  function pastille() {
    const barre = document.querySelector(".tabs"); if (!barre) return;
    const placer = () => {
      const b = barre.querySelector(".tab-btn.active"); if (!b || !b.offsetWidth) return;
      barre.style.setProperty("--px", b.offsetLeft + "px"); barre.style.setProperty("--py", b.offsetTop + "px");
      barre.style.setProperty("--pw", b.offsetWidth + "px"); barre.style.setProperty("--ph", b.offsetHeight + "px");
    };
    barre.addEventListener("click", () => requestAnimationFrame(placer));
    new ResizeObserver(placer).observe(barre); barre.querySelectorAll(".tab-btn").forEach(b => new ResizeObserver(placer).observe(b));
    placer();
  }

  // Menu de l'admin : sur le côté sur ordinateur, déroulé sous la barre sur téléphone.
  function menu() {
    const nav = document.querySelector(".top-nav.menu"); if (!nav) return;
    const rond = nav.querySelector("#menu-rond"), bas = nav.querySelector(".menu-bas"), onglets = [...nav.querySelectorAll(".tab-btn")], large = matchMedia("(min-width:900px)");
    const lien = nav.querySelector(".btn-back"), nom = () => (onglets.find(b => b.classList.contains("active")) || onglets[0]).firstChild.data.trim();
    const mettre = ouvert => {
      racine.classList.toggle("menu-ouvert", ouvert); rond.setAttribute("aria-expanded", ouvert); rond.setAttribute("aria-label", ouvert ? "Replier le menu" : "Dérouler le menu");
      [...onglets, lien, bas.querySelector(".menu-sortie")].forEach(b => { if (b) b.title = large.matches && !ouvert ? b.textContent.trim() : ""; });
    };
    const depart = () => mettre(deroule());
    const titre = () => { rond.querySelector("span").textContent = nom(); };
    rond.addEventListener("click", () => { const o = !racine.classList.contains("menu-ouvert"); mettre(o); if (large.matches) ecrire(localStorage, "segond_menu", o ? "ouvert" : "replie"); });
    onglets.forEach(b => b.addEventListener("click", () => setTimeout(() => { titre(); if (!large.matches) { mettre(false); scrollTo(0, 0); } }, 0)));
    document.addEventListener("click", e => { if (!large.matches && !nav.contains(e.target)) mettre(false); });
    addEventListener("keydown", e => { if (e.key === "Escape" && !large.matches && racine.classList.contains("menu-ouvert")) { mettre(false); rond.focus(); } });
    large.addEventListener("change", depart);
    bas.appendChild(document.getElementById("jour-nuit"));
    const ranger = () => { const b = document.querySelector('body>button[style*="9999"]'); if (b) { b.classList.add("menu-sortie"); lien.after(b); if (!racine.classList.contains("menu-ouvert") && large.matches) b.title = "Déconnexion"; } };
    ranger(); new MutationObserver(ranger).observe(document.body, { childList: true });
    depart(); titre();
    if (!lance) return;
    // La page reste cachée tant que l'accès n'est pas vérifié : l'animation part juste après.
    const pret = () => document.body.style.visibility !== "hidden";
    if (pret()) ouvrir(); else { const o = new MutationObserver(() => { if (pret()) { o.disconnect(); ouvrir(); } }); o.observe(document.body, { attributes: true, attributeFilter: ["style"] }); }
  }

  // Dans les filtres (.ch-segment), la pastille claire glisse sous le bouton choisi.
  function filtres() {
    document.querySelectorAll(".ch-segment").forEach(f => {
      const placer = () => {
        const b = f.querySelector(".active"); if (!b || !b.offsetWidth) return;
        f.style.setProperty("--sx", b.offsetLeft + "px"); f.style.setProperty("--sl", b.offsetWidth + "px");
        if (!f.classList.contains("pret")) requestAnimationFrame(() => f.classList.add("pret"));
      };
      new ResizeObserver(placer).observe(f);
      f.querySelectorAll("button").forEach(b => { new ResizeObserver(placer).observe(b); new MutationObserver(placer).observe(b, { attributes: true, attributeFilter: ["class"] }); });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const admin = document.getElementById("btn-admin-link");
    if (admin) { admin.parentElement.classList.add("a-admin"); admin.addEventListener("click", () => ecrire(sessionStorage, LANCE, "1")); }
    passer(document.body); curseur(); menu(); pastille(); filtres();
    new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) passer(n); }).observe(document.body, { childList: true, subtree: true });
  });
})();
