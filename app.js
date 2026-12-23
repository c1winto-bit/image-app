const TONES = {
  business: { c1: "#4d5a68", c2: "#9aa4ae", c3: "#1c2228" },
  western: { c1: "#8a3a22", c2: "#d4a056", c3: "#2a120c" },
  downtown: { c1: "#6a2d4a", c2: "#c27a98", c3: "#1a1018" },
  casual: { c1: "#5a6248", c2: "#d2c29a", c3: "#1c1d16" },
  outdoor: { c1: "#2f5a3e", c2: "#8fbe7a", c3: "#101810" },
  streetwear: { c1: "#2a3a58", c2: "#6a8ec8", c3: "#10141c" },
  "evening-out": { c1: "#3a3420", c2: "#d8b45a", c3: "#0e0c0a" },
  "texas-rodeo": { c1: "#5a3418", c2: "#e0c48a", c3: "#1a1008" },
};

const CAT_BY_AUDIENCE = {
  all: ["business", "western", "downtown", "casual", "outdoor", "streetwear", "evening-out", "texas-rodeo"],
  men: ["business", "western", "downtown", "casual", "outdoor", "streetwear", "evening-out", "texas-rodeo"],
  women: ["business", "western", "downtown", "casual", "outdoor", "streetwear", "evening-out", "texas-rodeo"],
};

// Placeholder checkout hooks — swap previewMode to false & add Payhip/Stripe links once approved
const CHECKOUT_CONFIG = {
  previewMode: true,
  tiers: {
    "one-time": { label: "One-Time App Unlock", price: "$14.99 once", url: "" },
    monthly: { label: "Monthly Trend Updates", price: "$3.99/mo", url: "" },
    quarterly: { label: "Quarterly Trend Updates", price: "$9.99/quarter", url: "" },
  },
};

const STORAGE_KEYS = {
  ageGate: "image_age_verified_21",
  savedLooks: "image_saved_looks_v1",
  installDismissed: "image_install_banner_dismissed",
};

let data = null;
let city = "austin";
let audience = "all";
let category = "all";
let openId = null;
let searchQuery = "";
let savedOnly = false;
let savedIds = new Set(loadSavedIds());
let deferredInstallPrompt = null;
let toastTimer = null;

const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function loadSavedIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.savedLooks);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedIds() {
  try {
    localStorage.setItem(STORAGE_KEYS.savedLooks, JSON.stringify([...savedIds]));
  } catch {}
}

function showToast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function cityName(id) {
  return (data.cities.find((c) => c.id === id) || {}).name || id;
}
function catName(id) {
  return (data.categories.find((c) => c.id === id) || {}).name || id;
}
function audName(id) {
  return (data.audiences.find((a) => a.id === id) || {}).name || id;
}
function visibleCatIds() {
  return CAT_BY_AUDIENCE[audience] || CAT_BY_AUDIENCE.all;
}
function coerceCategory() {
  if (category === "all") return;
  const vis = visibleCatIds();
  if (category === "school" || !vis.includes(category)) category = "all";
}
function pad(n) {
  return String(n).padStart(2, "0");
}

function creditLine(look) {
  const c = look.credit;
  if (!c || !c.photographer) return "";
  const src = c.source || "Unsplash";
  const name = escapeHtml(c.photographer);
  if (c.url) {
    return `<p class="credit">Photo: <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${name}</a> / ${escapeHtml(src)}</p>`;
  }
  return `<p class="credit">Photo: ${name} / ${escapeHtml(src)}</p>`;
}

function art(look, num, ratioClass) {
  const tone = TONES[look.category] || TONES.casual;
  const photo = look.image && look.image !== "placeholder";
  const img = photo
    ? `<img class="photo" src="${escapeHtml(look.image)}" alt="" loading="lazy" onerror="this.remove(); this.parentElement.classList.remove('has-photo');">`
    : "";
  return `<div class="ph ${ratioClass || ""} ${photo ? "has-photo" : ""}" style="--c1:${tone.c1};--c2:${tone.c2};--c3:${tone.c3}">
    <div class="mesh"></div>
    <div class="grain"></div>
    ${img}
    <span class="num">${pad(num)}</span>
    <span class="badge">Sample</span>
  </div>`;
}

function readHash() {
  const raw = (location.hash || "").replace(/^#\/?/, "");
  const parts = raw.split("/").map((p) => decodeURIComponent(p || ""));
  let c = parts[0];
  let a = parts[1];
  let k = parts[2];
  let id = parts[3];
  if (parts.length === 2 && a && !data.audiences.some((x) => x.id === a) && a !== "teens") {
    k = a;
    a = "all";
  }
  city = data.cities.some((x) => x.id === c) ? c : "austin";
  if (a === "teens") a = "all";
  audience = data.audiences.some((x) => x.id === a) ? a : "all";
  if (k === "school") k = "all";
  const validCat = k === "all" || data.categories.some((x) => x.id === k);
  category = validCat ? k : "all";
  coerceCategory();
  openId = id && data.looks.some((l) => l.id === id) ? id : null;
}

function writeHash() {
  const base = `#/${city}/${audience}/${category}`;
  const next = openId ? `${base}/${openId}` : base;
  if (location.hash !== next) history.replaceState(null, "", next);
}

function renderTabs() {
  $("city-tabs").innerHTML = data.cities.map((c) =>
    `<button class="tab" role="tab" type="button" data-city="${c.id}" aria-selected="${c.id === city}">${escapeHtml(c.name)}</button>`
  ).join("");

  $("aud-tabs").innerHTML = data.audiences.map((a) =>
    `<button class="aud" role="tab" type="button" data-aud="${a.id}" aria-selected="${a.id === audience}">${escapeHtml(a.name)}</button>`
  ).join("");

  const cats = [{ id: "all", name: "All looks" }, ...data.categories.filter((c) => visibleCatIds().includes(c.id))];
  $("cat-tabs").innerHTML = cats.map((c) =>
    `<button class="cat" role="tab" type="button" data-cat="${c.id}" aria-selected="${c.id === category}">${escapeHtml(c.name)}</button>`
  ).join("");

  $("saved-count").textContent = String(savedIds.size);
  $("saved-toggle").setAttribute("aria-pressed", String(savedOnly));
}

function filtered() {
  const q = searchQuery.trim().toLowerCase();
  return data.looks.filter((look) => {
    if (look.city !== city) return false;
    if (audience !== "all" && look.audience !== audience) return false;
    if (category !== "all" && look.category !== category) return false;
    if (savedOnly && !savedIds.has(look.id)) return false;
    if (q) {
      const hay = [
        look.title,
        look.description,
        look.category,
        look.where_to_buy,
        ...(look.tags || []),
        ...(look.pieces || []).map((p) => p.item),
      ].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function card(look, i) {
  const isSaved = savedIds.has(look.id);
  return `<div class="card-wrap">
    <button class="save-btn" type="button" data-save="${look.id}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from saved" : "Save look"}">
      ${isSaved ? "Saved" : "Save"}
    </button>
    <button class="card" type="button" data-open="${look.id}" aria-label="${escapeHtml(look.title)}">
      ${art(look, i)}
      <div class="bd">
        <p class="meta">${escapeHtml(catName(look.category))} · ${escapeHtml(audName(look.audience))}</p>
        <h3>${escapeHtml(look.title)}</h3>
        <span class="view">View look</span>
      </div>
    </button>
  </div>`;
}

function revealCards() {
  const cards = [...document.querySelectorAll(".card")];
  if (reduceMotion) {
    cards.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
  cards.forEach((el, i) => {
    el.style.transitionDelay = `${Math.min(i, 8) * 60}ms`;
    io.observe(el);
  });
}

function render() {
  coerceCategory();
  writeHash();
  renderTabs();

  const week = data.week.label;
  $("week-label").textContent = `This week · ${week}`;
  $("nav-week").textContent = `${cityName(city)} · This week · ${week}`;
  $("hero-city").textContent = cityName(city);

  const looks = filtered();
  const cityLabel = cityName(city);
  const audLabel = audience === "all" ? "all audiences" : audName(audience);
  const catLabel = category === "all" ? "all categories" : catName(category);
  const hasCityLooks = data.looks.some((l) => l.city === city);
  const hasAudLooks = data.looks.some((l) => l.city === city && (audience === "all" || l.audience === audience));

  $("grid").innerHTML = looks.map((look, i) => card(look, i + 1)).join("");
  $("grid").hidden = looks.length === 0;

  const empty = $("empty");
  if (looks.length) {
    empty.hidden = true;
    $("count").textContent = `${looks.length} sample look${looks.length === 1 ? "" : "s"} · ${cityLabel} · ${audLabel} · ${catLabel}${savedOnly ? " · saved" : ""}`;
    revealCards();
  } else {
    empty.hidden = false;
    $("count").textContent = `0 looks · ${cityLabel} · ${audLabel}`;
    if (savedOnly) {
      empty.innerHTML = `<h3>No saved looks yet</h3><p>Tap <strong>Save</strong> on any look to build your personal reference list offline.</p>`;
    } else if (searchQuery.trim()) {
      empty.innerHTML = `<h3>No matching looks</h3><p>Nothing matched "${escapeHtml(searchQuery.trim())}". Try another style, piece, or clear the search.</p>`;
    } else if (!hasCityLooks) {
      empty.innerHTML = `<h3>Looks coming soon</h3><p>Sample fashion cards are filled in for Austin only. ${escapeHtml(cityLabel)} will get weekly looks once real content is ready.</p>`;
    } else if (!hasAudLooks) {
      empty.innerHTML = `<h3>Looks coming soon</h3><p>No sample looks for ${escapeHtml(audLabel)} in ${escapeHtml(cityLabel)} this week.</p>`;
    } else {
      empty.innerHTML = `<h3>No looks in this category yet</h3><p>Sample looks for this audience are in other tabs. This category has no placeholder cards this week.</p>`;
    }
  }

  if (openId) openDrawer(openId, true);
  else closeDrawer(true);
}

function drawerMarkup(look, num) {
  const isSaved = savedIds.has(look.id);
  const pieces = look.pieces.map((p) =>
    `<li><span>${escapeHtml(p.item)}</span><span class="price">${escapeHtml(p.price_range)}</span></li>`
  ).join("");
  const tags = (look.tags || []).map((t) =>
    `<span class="tag-chip${t === "sample" ? " sample" : ""}">${escapeHtml(t)}</span>`
  ).join("");
  return `${art(look, num)}
    <div class="drawer-content">
      <p class="meta">${escapeHtml(catName(look.category))} · ${escapeHtml(cityName(look.city))} · ${escapeHtml(audName(look.audience))}</p>
      <h2 id="drawer-title">${escapeHtml(look.title)}</h2>
      <button type="button" class="drawer-save-btn" data-save="${look.id}" aria-pressed="${isSaved}">
        ${isSaved ? "Saved to Your List" : "Save Look"}
      </button>
      <p class="desc">${escapeHtml(look.description)}</p>
      <ul class="pieces">${pieces}</ul>
      <p class="buy">${escapeHtml(look.where_to_buy)}</p>
      <div class="tags">${tags}</div>
      ${creditLine(look)}
    </div>`;
}

function openDrawer(id, fromRender) {
  const looks = filtered();
  const look = data.looks.find((l) => l.id === id);
  if (!look) {
    openId = null;
    if (!fromRender) writeHash();
    return;
  }
  openId = id;
  const num = looks.findIndex((l) => l.id === id) + 1 || 1;
  $("drawer-body").innerHTML = drawerMarkup(look, num > 0 ? num : 1);
  $("overlay").hidden = false;
  document.body.style.overflow = "hidden";
  $("drawer").focus();
  if (!fromRender) writeHash();
}

function closeDrawer(fromRender) {
  openId = null;
  $("overlay").hidden = true;
  document.body.style.overflow = "";
  $("drawer-body").innerHTML = "";
  if (!fromRender) writeHash();
}

function openMembership() {
  $("membership-overlay").hidden = false;
  document.body.style.overflow = "hidden";
  $("membership-drawer").focus();
}

function closeMembership() {
  $("membership-overlay").hidden = true;
  if (!openId) document.body.style.overflow = "";
}

function handleCheckout(tierKey) {
  const tier = CHECKOUT_CONFIG.tiers[tierKey];
  if (!tier) return;
  if (CHECKOUT_CONFIG.previewMode || !tier.url) {
    showToast(`Preview Mode: ${tier.label} (${tier.price}) — checkout will open once live Payhip/Stripe links are approved.`);
    return;
  }
  window.open(tier.url, "_blank", "noopener,noreferrer");
}

function toggleSave(id) {
  if (savedIds.has(id)) {
    savedIds.delete(id);
    showToast("Removed from Saved looks.");
  } else {
    savedIds.add(id);
    showToast("Saved look for offline reference.");
  }
  persistSavedIds();
  render();
}

/* 21+ Age Gate */
function initAgeGate() {
  let verified = false;
  try { verified = localStorage.getItem(STORAGE_KEYS.ageGate) === "true"; } catch {}
  if (!verified) openAgeGate();
}

function openAgeGate() {
  $("gate-denied").hidden = true;
  $("age-gate").hidden = false;
  document.body.style.overflow = "hidden";
}

function confirmAgeGate() {
  try { localStorage.setItem(STORAGE_KEYS.ageGate, "true"); } catch {}
  $("age-gate").hidden = true;
  document.body.style.overflow = "";
}

/* PWA Install Prompt (Android/Chrome + iOS Safari) */
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

function showInstallPromptUI(force) {
  if (isStandalone()) return;
  let dismissed = false;
  try { dismissed = localStorage.getItem(STORAGE_KEYS.installDismissed) === "true"; } catch {}
  if (dismissed && !force) return;

  if (deferredInstallPrompt) {
    $("install-banner-text").innerHTML = "Install <strong>Image</strong> to your home screen for full-screen, offline access.";
    $("install-cta").textContent = "Install App";
    $("install-banner").hidden = false;
    $("nav-install-btn").hidden = false;
  } else if (isIosSafari()) {
    $("install-banner-text").innerHTML = "On iPhone/iPad: tap <strong>Share</strong> then <strong>Add to Home Screen</strong> to install <strong>Image</strong>.";
    $("install-cta").textContent = "How to Install";
    $("install-banner").hidden = false;
    $("nav-install-btn").hidden = false;
  } else if (force) {
    showToast("To install: open your browser menu and select 'Install App' or 'Add to Home Screen'.");
  }
}

async function triggerInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (outcome === "accepted") {
      $("install-banner").hidden = true;
      $("nav-install-btn").hidden = true;
      showToast("Image installed to your home screen.");
    }
    return;
  }
  if (isIosSafari()) {
    showToast("In Safari: tap the Share button at the bottom of your screen, then choose 'Add to Home Screen'.");
    return;
  }
  showToast("Open your browser menu and choose 'Install App' or 'Add to Home Screen'.");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

function onClick(e) {
  if (e.target.closest("#drawer-close") || e.target.id === "overlay") {
    closeDrawer(false);
    return;
  }
  if (e.target.closest("#membership-close") || e.target.id === "membership-overlay") {
    closeMembership();
    return;
  }
  if (e.target.closest("#nav-unlock-btn")) {
    openMembership();
    return;
  }
  if (e.target.closest("#nav-install-btn") || e.target.closest("#install-cta") || e.target.closest("#foot-install-btn")) {
    triggerInstall();
    return;
  }
  if (e.target.closest("#install-dismiss")) {
    $("install-banner").hidden = true;
    try { localStorage.setItem(STORAGE_KEYS.installDismissed, "true"); } catch {}
    return;
  }
  if (e.target.closest("#gate-confirm")) {
    confirmAgeGate();
    return;
  }
  if (e.target.closest("#gate-exit")) {
    $("gate-denied").hidden = false;
    return;
  }
  if (e.target.closest("#foot-gate-btn")) {
    openAgeGate();
    return;
  }
  if (e.target.closest("#saved-toggle")) {
    savedOnly = !savedOnly;
    render();
    return;
  }
  const checkoutBtn = e.target.closest("[data-checkout]");
  if (checkoutBtn) {
    handleCheckout(checkoutBtn.dataset.checkout);
    return;
  }
  const saveBtn = e.target.closest("[data-save]");
  if (saveBtn) {
    e.stopPropagation();
    toggleSave(saveBtn.dataset.save);
    return;
  }
  const openBtn = e.target.closest("[data-open]");
  if (openBtn) {
    openDrawer(openBtn.dataset.open, false);
    return;
  }
  const cityBtn = e.target.closest("[data-city]");
  if (cityBtn) {
    city = cityBtn.dataset.city;
    openId = null;
    render();
    return;
  }
  const audBtn = e.target.closest("[data-aud]");
  if (audBtn) {
    audience = audBtn.dataset.aud;
    openId = null;
    render();
    return;
  }
  const catBtn = e.target.closest("[data-cat]");
  if (catBtn) {
    category = catBtn.dataset.cat;
    openId = null;
    render();
  }
}

function onKey(e) {
  if (e.key === "Escape") {
    if (!$("membership-overlay").hidden) closeMembership();
    else if (openId) closeDrawer(false);
  }
}

function onScroll() {
  $("nav").classList.toggle("is-scrolled", window.scrollY > 12);
}

async function init() {
  registerServiceWorker();
  initAgeGate();

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    showInstallPromptUI(false);
  });
  window.addEventListener("appinstalled", () => {
    $("install-banner").hidden = true;
    $("nav-install-btn").hidden = true;
    deferredInstallPrompt = null;
  });
  if (isIosSafari()) showInstallPromptUI(false);

  const res = await fetch("data/looks.json");
  data = await res.json();
  readHash();
  render();

  const searchInput = $("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value || "";
      render();
    });
  }

  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => { readHash(); render(); });
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

init().catch((err) => {
  $("empty").hidden = false;
  $("empty").innerHTML = `<h3>Could not load looks</h3><p>${escapeHtml(err.message)}. Open this site through a local or HTTPS server so data/looks.json can load.</p>`;
});
