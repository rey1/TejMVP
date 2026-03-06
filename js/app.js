// ./js/app.js

(() => {
  // ----------------------
  // localStorage keys
  // ----------------------
  const CART_KEY = "utm_cart";        // cart array
  const PROFILE_KEY = "utm_profile";  // user profile object
  const NEXT_KEY = "utm_next";        // post-login redirect path

  // ----------------------
  // JSON helpers
  // ----------------------
  function safeJsonParse(raw, fallback) { // safe parse for corrupted storage
    try { return JSON.parse(raw); }       // parse JSON
    catch { return fallback; }            // fallback on failure
  }

  // ----------------------
  // Cart badge (global UI)
  // ----------------------
  function readCart() {                               // read cart array
    const raw = localStorage.getItem(CART_KEY);       // get JSON string
    const parsed = raw ? safeJsonParse(raw, []) : []; // parse or []
    return Array.isArray(parsed) ? parsed : [];       // enforce array
  }

  function cartCount(cart) {                          // sum qty across items
    return cart.reduce((sum, it) => sum + (Number(it.qty) || 0), 0); // qty 
  }

  function updateCartBadge() {                        // render cartCount into #cartCount
    const el = document.getElementById("cartCount");  // badge span
    if (!el) return;                                  // skip if not present
    el.textContent = `(${cartCount(readCart())})`;     // update badge
  }

  function wireCartBtnIfButton() {                    // back-compat for <button id="cartBtn">
    const btn = document.getElementById("cartBtn");   // cart control
    if (!btn) return;                                 // skip if missing
    if (btn.tagName === "BUTTON") {                   // only handle buttons
      btn.addEventListener("click", () => {           // click -> navigate
        window.location.href = "./cart.html";         // go to cart
      });
    }
  }

  // ----------------------
  // Profile (Account page)
  // ----------------------
  function readProfile() {                            // load profile from storage
    const raw = localStorage.getItem(PROFILE_KEY);    // read JSON string
    return raw ? safeJsonParse(raw, null) : null;     // parse or null
  }

  function writeProfile(p) {                          // save profile to storage
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); // stringify object
  }

  function initials(first, last) {                    // compute avatar initials
    const a = (first || "").trim().slice(0, 1).toUpperCase(); // first initial
    const b = (last || "").trim().slice(0, 1).toUpperCase();  // last initial
    return (a + b).trim() || "U";                     // default fallback
  }

  function updateProfileHeaderFromInputs() {           // sync header UI with inputs
    const first = document.getElementById("first")?.value ?? ""; // input value
    const last  = document.getElementById("last")?.value ?? "";  // input value
    const email = document.getElementById("email")?.value ?? ""; // input value

    const avatar = document.getElementById("avatar");            // avatar node
    const nameEl = document.getElementById("profileName");       // name node
    const emailEl = document.getElementById("profileEmail");     // email node

    if (avatar) avatar.textContent = initials(first, last);      // render initials
    if (nameEl) nameEl.textContent = `${first} ${last}`.trim() || "User"; // render name
    if (emailEl) emailEl.textContent = email || "—";             // render email
  }

  function hydrateAccountForm() {                      // populate inputs from storage
    const p = readProfile();                           // load saved profile
    if (!p) {                                          // if none saved yet
      updateProfileHeaderFromInputs();                 // sync header from defaults
      return;                                          // stop
    }

    const first = document.getElementById("first");    // input node
    const last  = document.getElementById("last");     // input node
    const email = document.getElementById("email");    // input node
    const postal = document.getElementById("postal");  // input node
    const role = document.getElementById("role");      // select node

    const legacyName = String(p.name ?? "").trim();    // legacy compatibility
    const parts = legacyName ? legacyName.split(/\s+/) : []; // tokenize

    if (first) first.value = (p.first ?? parts[0] ?? ""); // hydrate first
    if (last)  last.value  = (p.last  ?? (parts.length > 1 ? parts.slice(1).join(" ") : "") ?? ""); // hydrate last
    if (email) email.value = (p.email ?? "");             // hydrate email
    if (postal) postal.value = (p.postal ?? "");          // hydrate postal
    if (role) role.value = (p.role ?? "Student");         // hydrate role

    updateProfileHeaderFromInputs();                  // refresh header after hydration
  }

  function readNextPath() {                           // read NEXT redirect path
    const next = String(localStorage.getItem(NEXT_KEY) || "").trim(); // get stored path
    return next || "";                                 // normalize empty
  }

  function clearNextPath() {                          // clear NEXT after use
    try { localStorage.removeItem(NEXT_KEY); } catch {} // ignore quota errors
  }

  function saveAccountProfile() {                     // validate + save profile
    const profile = {                                 // build profile object
      first: document.getElementById("first")?.value?.trim() ?? "",  // read first
      last: document.getElementById("last")?.value?.trim() ?? "",    // read last
      email: document.getElementById("email")?.value?.trim() ?? "",  // read email
      postal: document.getElementById("postal")?.value?.trim() ?? "",// read postal
      role: document.getElementById("role")?.value ?? "Student",     // read role
    };

    if (!profile.email || !profile.email.includes("@")) { // minimal email validation
      alert("Please enter a valid email address.");       // UX feedback
      return;                                             // abort save
    }

    writeProfile(profile);                               // persist profile
    updateProfileHeaderFromInputs();                     // refresh header
    alert("Saved.");                                     // confirmation

    const next = readNextPath();                         // check redirect target
    if (next) {                                          // if a redirect exists
      clearNextPath();                                   // consume redirect
      window.location.href = next;                       // go back to requested page
    }
  }

  function changePasswordDemo() {                        // demo-only flow
    const ok = confirm("Demo only: This would open a password reset flow. Continue?"); // confirm
    if (!ok) return;                                     // abort
    alert("Password reset link sent (demo).");           // feedback
  }

  // ----------------------
  // Logout 
  // ----------------------
  function logoutDemo(e) {                               // clear profile and redirect
    e?.preventDefault?.();                               // stop anchor default
    try { localStorage.removeItem(PROFILE_KEY); } catch {} // remove profile
    try { localStorage.removeItem(NEXT_KEY); } catch {}    // remove redirect hint
    alert("Logged out");                         // feedback
    window.location.href = "./";                         // go home
  }

  function wireGlobalLogout() {                          // attach logout handler
    const handler = (e) => logoutDemo(e);                // stable callback

    document.querySelectorAll("[data-logout], .js-logout") // preferred hooks
      .forEach((el) => el.addEventListener("click", handler)); // bind clicks

    document.getElementById("logoutBtn")                 // legacy hook
      ?.addEventListener("click", handler);              // bind if present
  }

  // ----------------------
  // Account page initializer
  // ----------------------
  function initAccountPageIfPresent() {                  // run only if inputs exist
    const hasFirst = !!document.getElementById("first"); // detect account page
    const hasEmail = !!document.getElementById("email"); // detect account page
    if (!hasFirst && !hasEmail) return;                  // skip other pages

    hydrateAccountForm();                                // hydrate inputs from storage

    ["first", "last", "email"].forEach((id) => {         // live header updates
      document.getElementById(id)
        ?.addEventListener("input", updateProfileHeaderFromInputs); // bind input
    });

    document.getElementById("saveBtn")
      ?.addEventListener("click", saveAccountProfile);   // bind save

    document.getElementById("pwdBtn")
      ?.addEventListener("click", changePasswordDemo);   // bind demo password
  }

  // ----------------------
  // Global init
  // ----------------------
  document.addEventListener("DOMContentLoaded", () => {   // run after DOM ready
    updateCartBadge();                                   // initial badge sync

    window.addEventListener("storage", (e) => {           // cross-tab sync
      if (e.key === CART_KEY) updateCartBadge();          // update badge if cart changed
    });

    wireCartBtnIfButton();                               // support button cart controls
    wireGlobalLogout();                                  // support logout hooks
    initAccountPageIfPresent();                          // account-only setup
  });
})();