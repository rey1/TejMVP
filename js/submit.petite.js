// ./js/submit.petite.js
(() => {
  // ----------------------
  // localStorage keys
  // ----------------------
  const POSTS_KEY = "utm_posts_v1";        // all posts live here
  const PROFILE_KEY = "utm_profile";       // logged-in user profile

  // ----------------------
  // JSON helpers
  // ----------------------
  function safeJsonParse(raw, fallback) {  // safe JSON parse
    try { return JSON.parse(raw); }
    catch { return fallback; }
  }

  // ----------------------
  // Profile helpers
  // ----------------------
  function currentUserEmail() {            // get current user email
    const raw = localStorage.getItem(PROFILE_KEY);
    const p = raw ? safeJsonParse(raw, null) : null;
    const email = String(p?.email || "").trim();
    return email || "demo@local";
  }

  // ----------------------
  // Posts storage
  // ----------------------
  function loadPosts() {                   // load posts array from storage
    const raw = localStorage.getItem(POSTS_KEY);
    const parsed = raw ? safeJsonParse(raw, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }

  // Quota guard: keep newest posts and remove old base64 photos
  function shrinkPostsForStorage(posts) {
    const maxPosts = 30;                   // keep newest 30 posts
    const keepImagesFor = 10;              // keep photos for newest 10 posts
    const placeholder = "./img/placeholder.png";

    const sliced = posts.slice(0, maxPosts);

    for (let i = keepImagesFor; i < sliced.length; i++) {
      const p = sliced[i];
      if (!p || typeof p !== "object") continue;

      delete p.photoDataUrl;
      if (!p.img) p.img = placeholder;
    }

    return sliced;
  }

  function savePosts(posts) {              // save posts with storage-full handling
    const cleaned = shrinkPostsForStorage(posts);

    try {
      localStorage.setItem(POSTS_KEY, JSON.stringify(cleaned));
      return true;
    } catch (e) {
      console.error("savePosts failed:", e);
      alert("Storage is full. Upload a smaller image or delete older posts.");
      return false;
    }
  }

  // ----------------------
  // IDs
  // ----------------------
  function makeId() {                      // simple unique id
    return globalThis.crypto?.randomUUID?.()
      ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  // ----------------------
  // Expiry normalization
  // ----------------------
  function normalizeExpiryToIso(expStr) {  // allow "2h" or a date string
    const str = String(expStr || "").trim();
    if (!str) return "";

    const m = str.toLowerCase().match(
      /^(\d+)\s*(m|min|mins|h|hr|hrs|d|day|days|w|wk|wks|week|weeks)$/
    );

    if (m) {
      const n = Number(m[1]) || 0;
      const unit = m[2];

      const minute = 60 * 1000;
      const hour = 60 * minute;
      const day = 24 * hour;
      const week = 7 * day;

      let addMs = 0;
      if (unit.startsWith("m")) addMs = n * minute;
      else if (unit.startsWith("h")) addMs = n * hour;
      else if (unit.startsWith("d")) addMs = n * day;
      else if (unit.startsWith("w")) addMs = n * week;

      return addMs > 0 ? new Date(Date.now() + addMs).toISOString() : "";
    }

    const ms = Date.parse(str);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : str;
  }

  // ----------------------
  // Image processing
  // ----------------------
  function readFileAsDataURL(file, maxW = 700, quality = 0.7) {
    return new Promise((resolve) => {
      if (!file) return resolve("");

      const img = new Image();
      const reader = new FileReader();

      reader.onload = () => {
        img.onload = () => {
          const scale = Math.min(1, maxW / img.width);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);

          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;

          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve("");
          ctx.drawImage(img, 0, 0, w, h);

          resolve(canvas.toDataURL("image/jpeg", quality));
        };

        img.onerror = () => resolve("");
        img.src = String(reader.result || "");
      };

      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  }

  // Hard cap for base64 size
  const MAX_PHOTO_DATAURL_LEN = 300_000;  // protects localStorage size

  // ----------------------
  // Petite Vue app
  // ----------------------
  function SubmitApp() {
    return {
      // Form fields
      title: "",                           // food title
      desc: "",                            // description
      qty: 1,                              // quantity available
      exp: "",                             // expiry input
      loc: "",                             // pickup location
      time: "",                            // pickup time
      diets: [],                           // diet tags
      photoDataUrl: "",                    // photo data

      submitting: false,                   // prevents double submit

      async onPhotoChange(e) {
        const file = e?.target?.files?.[0] || null;
        const dataUrl = await readFileAsDataURL(file, 700, 0.7);
        this.photoDataUrl = (dataUrl && dataUrl.length <= MAX_PHOTO_DATAURL_LEN) ? dataUrl : "";
      },

      submitPost() {                       // main submit handler
        if (this.submitting) return;
        this.submitting = true;

        try {
          const title = String(this.title || "").trim();
          if (!title) {
            alert("Title is required.");
            return;
          }

          const post = {
            id: makeId(),
            donorEmail: currentUserEmail(),
            title,
            desc: String(this.desc || "").trim(),
            qty: Math.max(1, Number(this.qty) || 1),
            exp: normalizeExpiryToIso(this.exp),
            loc: String(this.loc || "").trim(),
            time: String(this.time || "").trim(),
            diets: Array.isArray(this.diets) ? this.diets.slice() : [],
            photoDataUrl: String(this.photoDataUrl || "").trim(),
            img: "",
            createdAt: new Date().toISOString(),
            status: "Available",           // phase 1 status
          };

          if (!post.photoDataUrl) post.img = "./img/placeholder.png";

          const posts = loadPosts();
          posts.unshift(post);

          if (!savePosts(posts)) return;
          window.location.href = "./demo.html";
        } catch (err) {
          console.error("submitPost failed:", err);
          alert("Could not save your post. Check console.");
        } finally {
          this.submitting = false;
        }
      },
    };
  }

  // ----------------------
  // Bootstrapping
  // ----------------------
  document.addEventListener("DOMContentLoaded", () => {
    if (!window.PetiteVue) {
      console.error("PetiteVue not loaded. Check script order in submit.html.");
      return;
    }
    PetiteVue.createApp({ SubmitApp }).mount();
  });
})();