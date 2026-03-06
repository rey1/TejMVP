// ./js/impact.petite.js
(() => {
  // ----------------------
  // localStorage keys
  // ----------------------
  const PROFILE_KEY = "utm_profile";     // user profile object
  const CLAIMS_KEY = "utm_claims_v1";    // claims array 

  // ----------------------
  // JSON helpers
  // ----------------------
  function JsonParse(raw, fallback) { // JSON parse 
    try { return JSON.parse(raw); }
    catch { return fallback; }
  }

  function readObject(key) {              // read value from localStorage
    const raw = localStorage.getItem(key); // fetch JSON string
    const parsed = raw ? JsonParse(raw, null) : null; // parse or null
    return (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? parsed : null; 
  }

  function readArray(key) {               // read array value from localStorage
    const raw = localStorage.getItem(key); // fetch raw JSON string
    const parsed = raw ? JsonParse(raw, []) : []; // parse 
    return Array.isArray(parsed) ? parsed : []; //  return array
  }

  // ----------------------
  // Formatting helpers
  // ----------------------
  function timeOfDayNow() {                // current time for greeting
    const h = new Date().getHours();
    if (h < 12) return "Morning";
    if (h < 18) return "Afternoon";
    return "Evening";
  }

  // ----------------------
  // Domain computation
  // ----------------------
  function computePickedUpSavesForUser(claims, email) { // total items picked up by user
    if (!email) return 0;                              

    // only count claims that belong to the current user and are marked as "Picked up"
    const picked = claims.filter((c) =>
      c?.userEmail === email && (c?.status || "") === "Picked up"
    );

    // sum item quantities in all picked-up claims
    return picked.reduce((sum, c) => {
      const items = Array.isArray(c?.items) ? c.items : [];
      const qtySum = items.reduce((s, it) => s + (Number(it?.qty) || 1), 0);
      return sum + qtySum;
    }, 0);
  }

  // ----------------------
  // Petite Vue app
  // ----------------------
  function ImpactApp() {
    return {
      // Session/user
      userEmail: "guest@local",            // current user email (fallback for demo)
      firstName: "User",                   // greeting label
      timeOfDay: timeOfDayNow(),           // greeting time bucket

      // Impact
      saves: 0,                            // number of items picked up by this user
      points: 0,                           // points 

      init() {
        const p = readObject(PROFILE_KEY) || {};          // load profile 

       
        this.userEmail = String(p.email || "").trim() || "guest@local";

        // extracting first name for greeting 
        this.firstName = String(p.first || "User").trim().split(/\s+/)[0] || "User";

        this.refresh();                                   // compute initial state
      },

      refresh() {
        const claims = readArray(CLAIMS_KEY);             // read all claims

        // points represent how many items the user actually picked up
        this.saves = computePickedUpSavesForUser(claims, this.userEmail);
        this.points = this.saves;
      },
    };
  }

  // ----------------------
  // Bootstrapping
  // ----------------------
  document.addEventListener("DOMContentLoaded", () => {   // wait for DOM
    if (!window.PetiteVue) {                              
      console.error("PetiteVue not loaded. Check the script order in impact.html.");
      return;
    }
    PetiteVue.createApp({ ImpactApp }).mount();           // mount to v-scope
  });
})();