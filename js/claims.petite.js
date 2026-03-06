// ./js/claims.petite.js

//localStorage keys
const PROFILE_KEY = "utm_profile";   //profile object 
const CLAIMS_KEY  = "utm_claims_v1"; //claims array
const POSTS_KEY   = "utm_posts_v1";  //posts array 
const POINTS_KEY  = "utm_points_v1"; //points map:

//claim status text
const CLAIM_STATUS = {
  READY: "Ready for pickup",
  PICKED: "Picked up",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
  DISCARDED: "Discarded",
};

//post status text
const POST_STATUS = {
  AVAILABLE: "Available",
  CLAIMED: "Claimed",
  DISCARDED: "Discarded",
};


//parsing json safely so broken storage doesnt crash
function safeJsonParse(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}


//reads profile from storage
function readProfile() {
  const raw = localStorage.getItem(PROFILE_KEY);
  return raw ? safeJsonParse(raw, null) : null;
}


//reads claims array from storage
function readClaimsRaw() {
  const raw = localStorage.getItem(CLAIMS_KEY);
  const parsed = raw ? safeJsonParse(raw, []) : [];
  return Array.isArray(parsed) ? parsed : [];
}


//writes claims array to storage
function writeClaimsRaw(claims) {
  try {
    localStorage.setItem(CLAIMS_KEY, JSON.stringify(claims));
    return true;
  } catch (e) {
    console.error("writeClaimsRaw failed:", e);
    alert("Storage is full. Could not update claims.");
    return false;
  }
}


//reads posts array from storage
function readPostsRaw() {
  const raw = localStorage.getItem(POSTS_KEY);
  const parsed = raw ? safeJsonParse(raw, []) : [];
  return Array.isArray(parsed) ? parsed : [];
}


//writing posts array to storage
function writePostsRaw(posts) {
  try {
    localStorage.setItem(POSTS_KEY, JSON.stringify(posts));
    return true;
  } catch (e) {
    console.error("writePostsRaw failed:", e);
    alert("Storage is full. Could not update Food Board.");
    return false;
  }
}


//finding a post index by id
function findPostIndex(posts, postId) {
  return posts.findIndex((p) => String(p?.id) === String(postId));
}


//getting available qty from a post 
function getAvail(p) {
  const q = Number(p?.qtyAvailable ?? p?.qty ?? 0);
  return Math.max(0, q);
}


//adding available qty back into a post 
function setAvail(p, newQty) {
  const q = Math.max(0, Number(newQty) || 0);

  if ("qtyAvailable" in p) p.qtyAvailable = q;
  else p.qty = q;

  p.status = q <= 0 ? POST_STATUS.CLAIMED : POST_STATUS.AVAILABLE;
}


//removing claim fields from a post
function clearClaimFlags(p) {
  delete p.claimId;
  delete p.claimedBy;
}


//reading points map from storage
function readPointsRaw() {
  const raw = localStorage.getItem(POINTS_KEY);
  const parsed = raw ? safeJsonParse(raw, {}) : {};
  return parsed && typeof parsed === "object" ? parsed : {};
}


//writing points map to storage 
function writePointsRaw(points) {
  try {
    localStorage.setItem(POINTS_KEY, JSON.stringify(points));
    return true;
  } catch (e) {
    console.error("writePointsRaw failed:", e);
    return false;
  }
}


//adding pointsto a donor email
function addPoints(email, delta) {
  const e = String(email || "").trim().toLowerCase();
  if (!e) return;

  const pts = readPointsRaw();
  pts[e] = (Number(pts[e]) || 0) + (Number(delta) || 0);
  writePointsRaw(pts);
}


//normalizing stored claim status string
function normalizeClaimStatus(s) {
  const v = String(s || "").trim().toLowerCase();

  if (v === "ready for pickup") return CLAIM_STATUS.READY;
  if (v === "picked up" || v === "picked") return CLAIM_STATUS.PICKED;
  if (v === "cancelled" || v === "canceled") return CLAIM_STATUS.CANCELLED;
  if (v === "returned") return CLAIM_STATUS.RETURNED;
  if (v === "discarded") return CLAIM_STATUS.DISCARDED;

  return CLAIM_STATUS.READY;
}


//normalizing a claim into a stable shape
function normalizeClaim(c) {
  const items = Array.isArray(c?.items) ? c.items : [];

  return {
    id: String(c?.id || Date.now()),
    userEmail: String(c?.userEmail || ""),
    createdAt: c?.createdAt || new Date().toISOString(),
    status: normalizeClaimStatus(c?.status),
    items: items.map((it) => ({
      postId: String(it?.postId ?? it?.id ?? ""),
      title: String(it?.title ?? "Item"),
      desc: String(it?.desc ?? ""),
      img: String(it?.img ?? ""),
      qty: Math.max(1, Number(it?.qty) || 1),
      exp: String(it?.exp ?? ""),
      loc: String(it?.loc ?? ""),
      time: String(it?.time ?? ""),
    })),
  };
}


//format ISO date 
function fmtDateShort(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}


//time ago formatter
function fmtTimeAgo(iso) {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;

  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;

  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;

  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}


//parseing exp string 
function parseExpiryMsOrNull(expStr, baseMs) {
  const str = String(expStr || "").trim();
  if (!str) return null;

  const m = str.toLowerCase().match(
    /^(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks)$/
  );

  //converting relative time 
  if (m) {
    const n = Number(m[1]) || 0;
    const unit = m[2];

    let addMs = 0;
    if (unit.startsWith("m")) addMs = n * 60 * 1000;
    else if (unit.startsWith("h")) addMs = n * 60 * 60 * 1000;
    else if (unit.startsWith("d")) addMs = n * 24 * 60 * 60 * 1000;
    else if (unit.startsWith("w")) addMs = n * 7 * 24 * 60 * 60 * 1000;

    if (addMs <= 0) return null;

    //claim createdAt time is the base time
    const base = Number.isFinite(baseMs) ? baseMs : Date.now();
    return base + addMs;
  }

  // date string 
  const ms = Date.parse(str);
  return Number.isFinite(ms) ? ms : null;
}


//missed pickup cutoff 
const MISSED_AFTER_MS = 6 * 60 * 60 * 1000;


//checking claim older than missed cutoff
function shouldConsiderMissed(claim) {
  const created = Date.parse(claim?.createdAt || "");
  if (!Number.isFinite(created)) return false;
  return (Date.now() - created) > MISSED_AFTER_MS;
}


//returns items if not expired and discards if expired
function resolveMissedClaim(allClaims, claimIdx, posts) {
  const claim = allClaims[claimIdx];

  //only READY claims can be missed
  if (claim.status !== CLAIM_STATUS.READY) return false;

  //only if older than missed cutoff
  if (!shouldConsiderMissed(claim)) return false;

  const createdMs = Date.parse(claim.createdAt || "");
  const baseMs = Number.isFinite(createdMs) ? createdMs : Date.now();

  //find the earliest expiry among items
  let bestBeforeMs = null;
  for (const it of (claim.items || [])) {
    const ms = parseExpiryMsOrNull(it.exp, baseMs);
    if (ms !== null) bestBeforeMs = bestBeforeMs === null ? ms : Math.min(bestBeforeMs, ms);
  }

  const now = Date.now();
  const expired = bestBeforeMs !== null ? (now > bestBeforeMs) : false;

  //the item is not expired so return inventory back and mark claim returned
  if (!expired) {
    for (const it of (claim.items || [])) {
      const postId = String(it.postId || "").trim();
      if (!postId) continue;

      const pIdx = findPostIndex(posts, postId);
      if (pIdx < 0) continue;

      const p = posts[pIdx];
      setAvail(p, getAvail(p) + (Number(it.qty) || 1));
      clearClaimFlags(p);
    }

    allClaims[claimIdx].status = CLAIM_STATUS.RETURNED;
    return true;
  }

  //expired discarded claim
  for (const it of (claim.items || [])) {
    const postId = String(it.postId || "").trim();
    if (!postId) continue;

    const pIdx = findPostIndex(posts, postId);
    if (pIdx < 0) continue;

    const p = posts[pIdx];

    //consistent status with remaining qty
    p.status = getAvail(p) > 0 ? POST_STATUS.AVAILABLE : POST_STATUS.CLAIMED;
    clearClaimFlags(p);
  }

  allClaims[claimIdx].status = CLAIM_STATUS.DISCARDED;
  return true;
}


function ClaimsApp() {
  return {
    //current user email
    userEmail: "guest@local",

    //all claims
    claims: [],

    //claims that are READY 
    activeClaims: [],

    //initial state
    init() {
      const profile = readProfile();
      this.userEmail = String(profile?.email || "").trim().toLowerCase() || "guest@local";

      //handling missed claims 
      this.reconcileFlowchart();

      //load claims 
      this.refresh();

      //update if another tab changes storage
      window.addEventListener("storage", (e) => {
        if (e.key === CLAIMS_KEY || e.key === PROFILE_KEY || e.key === POSTS_KEY) {
          this.reconcileFlowchart();
          this.refresh();
        }
      });
    },

    //scan READY claims and convert missed ones to RETURNED or DISCARDED
    reconcileFlowchart() {
      const all = readClaimsRaw().map(normalizeClaim);
      const posts = readPostsRaw();

      let changed = false;

      for (let i = 0; i < all.length; i++) {
        if (all[i].status === CLAIM_STATUS.READY) {
          if (resolveMissedClaim(all, i, posts)) changed = true;
        }
      }

      if (changed) {
        //save both because resolveMissedClaim changes claims and posts
        const okPosts = writePostsRaw(posts);
        const okClaims = writeClaimsRaw(all);

        if (!okPosts || !okClaims) console.warn("Reconcile partially saved.");
      }
    },

    //load and filter claims for current user
    refresh() {
      const all = readClaimsRaw().map(normalizeClaim);

      const mine = all
        .filter((c) => String(c.userEmail || "").toLowerCase() === this.userEmail)
        .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));

      this.claims = mine;

      //READY claims go to the top section
      this.activeClaims = mine.filter((c) => c.status === CLAIM_STATUS.READY);
    },

    //history list excludes READY claims
    get history() {
      return this.claims.filter((c) => c.status !== CLAIM_STATUS.READY);
    },

    //get image for the top post in claim page
    claimImg(c) {
      const it = c?.items?.[0];
      if (!it) return "";

      const posts = readPostsRaw();
      const p = posts.find((x) => String(x.id) === String(it.postId));
      return String(p?.photoDataUrl || p?.img || it.img || "").trim();
    },

    //get title for claim card
    claimTitle(c) {
      const it = c?.items?.[0];
      return it?.title || "Claim";
    },

    //sum qty across items in this claim
    claimQtyTotal(c) {
      const items = c?.items || [];
      return items.reduce((s, it) => s + (Number(it.qty) || 1), 0);
    },

    //time label for claim card
    claimTimeText(c) {
      if (!c) return "—";
      return `${fmtTimeAgo(c.createdAt)} · ${fmtDateShort(c.createdAt)}`;
    },

    //list a few item names for claims card
    claimItemsText(c) {
      const items = c?.items || [];
      const names = items.map((it) => it.title).slice(0, 4);
      const more = items.length > 4 ? ` +${items.length - 4} more` : "";
      return names.length ? names.join(", ") + more : "";
    },

    //history title
    historyTitle(c) {
      const first = c.items?.[0]?.title || "Claim";
      return c.items?.length > 1 ? `${first} + ${c.items.length - 1} more` : first;
    },

    //history details text
    historyDetails(c) {
      const total = (c.items || []).reduce((s, it) => s + (Number(it.qty) || 1), 0);
      return `${c.status} · Qty ${total} · ${fmtDateShort(c.createdAt)}`;
    },

    //css class for status
    pillClass(c) {
      if (c.status === CLAIM_STATUS.PICKED) return "pill--picked";
      if (c.status === CLAIM_STATUS.CANCELLED) return "pill--cancel";
      if (c.status === CLAIM_STATUS.RETURNED) return "pill--return";
      if (c.status === CLAIM_STATUS.DISCARDED) return "pill--discard";
      return "";
    },

    //button picked up
    markPickedUp(c) {
      this.confirmPickup(c.id);
    },

    //button cancel
    cancel(c) {
      this.cancelAndReturn(c.id);
    },

    //set a READY claim to PICKED and add points to donor
    confirmPickup(claimId) {
      const all = readClaimsRaw().map(normalizeClaim);
      const idx = all.findIndex((x) => x.id === claimId);
      if (idx < 0) return;

      const claim = all[idx];

      //only ready posts can be picked up
      if (claim.status !== CLAIM_STATUS.READY) {
        alert("This claim is not in a pickup-ready state.");
        return;
      }

      const posts = readPostsRaw();

      //give points to donorEmail on the claim
      for (const it of (claim.items || [])) {
        const postId = String(it.postId || "").trim();
        if (!postId) continue;

        const pIdx = findPostIndex(posts, postId);
        if (pIdx < 0) continue;

        const donorEmail = String(posts[pIdx]?.donorEmail || "").trim().toLowerCase();
        if (donorEmail) addPoints(donorEmail, Number(it.qty) || 1);
      }

      all[idx].status = CLAIM_STATUS.PICKED;

      if (!writeClaimsRaw(all)) return;
      this.refresh();
    },

    //cancel a READY claim and return inventory back to posts
    cancelAndReturn(claimId) {
      const all = readClaimsRaw().map(normalizeClaim);
      const idx = all.findIndex((x) => x.id === claimId);
      if (idx < 0) return;

      const claim = all[idx];

      //only READY can be cancelled
      if (claim.status !== CLAIM_STATUS.READY) {
        alert("Only claims that are ready for pickup can be cancelled.");
        return;
      }

      const posts = readPostsRaw();

      //return qty to inventory
      for (const it of (claim.items || [])) {
        const postId = String(it.postId || "").trim();
        if (!postId) continue;

        const pIdx = findPostIndex(posts, postId);
        if (pIdx < 0) continue;

        const p = posts[pIdx];
        setAvail(p, getAvail(p) + (Number(it.qty) || 1));
        clearClaimFlags(p);
      }

      all[idx].status = CLAIM_STATUS.CANCELLED;

      //save both stores
      if (!writePostsRaw(posts)) return;
      if (!writeClaimsRaw(all)) return;

      this.refresh();
    },
  };
}


//start petite vue after dom loads
document.addEventListener("DOMContentLoaded", () => {
  //petite vue must be loaded before this
  if (!window.PetiteVue) {
    console.error("PetiteVue not loaded. Check script order in claims.html.");
    return;
  }

  //mount the app
  PetiteVue.createApp({ ClaimsApp }).mount();
});