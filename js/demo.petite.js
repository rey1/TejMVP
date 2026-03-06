// ./js/demo.petite.js

(() => {
  //localStorage keys
  const POSTS_KEY = "utm_posts_v1";
  const CART_KEY = "utm_cart";
  const PROFILE_KEY = "utm_profile";
  const NEXT_KEY = "utm_next";

  //post status text
  const POST_STATUS = {
    AVAILABLE: "Available",
    CLAIMED: "Claimed",
    DISCARDED: "Discarded",
    UNAVAILABLE: "Unavailable",
  };


  //parse json safely so broken storage doesnt crash
  function safeJsonParse(raw, fallback) {
    try { return JSON.parse(raw); } catch { return fallback; }
  }


  //read profile from storage
  function readProfile() {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? safeJsonParse(raw, null) : null;
  }


  //get signed in email (empty string if not signed in)
  function getSignedInEmail() {
    const p = readProfile();
    return String(p?.email ?? "").trim();
  }


  //if not signed in, save "next page" and redirect to account.html
  function requireSignInOrRedirect(nextPath = "./demo.html") {
    const email = getSignedInEmail();
    if (email) return email;

    //save where to come back after sign in
    localStorage.setItem(NEXT_KEY, nextPath);

    alert("Please sign in to add items to your cart.");
    window.location.href = "./signup.html";
    return "";
  }


  //read posts array from storage
  function readPostsRaw() {
    const raw = localStorage.getItem(POSTS_KEY);
    const parsed = raw ? safeJsonParse(raw, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }


  //read cart array from storage
  function readCartRaw() {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? safeJsonParse(raw, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }


  //write cart array to storage
  function writeCartRaw(cart) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
      return true;
    } catch (e) {
      console.error("writeCartRaw failed:", e);
      alert("Storage is full. Could not update cart.");
      return false;
    }
  }


  //count total qty in cart 
  function cartCount(cart) {
    return cart.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
  }


  //update the cart count badge in navbar
  function setCartCountUI(cart) {
    const el = document.getElementById("cartCount");
    if (!el) return;
    el.textContent = `(${cartCount(cart)})`;
  }


    //normalize a post object so UI always has consistent fields
  function normalizePost(p) {
    //qty (supports qtyAvailable or qty)
    const qty = Math.max(0, Number(p?.qtyAvailable ?? p?.qty ?? 0) || 0);

    //pick an image to display
    const imgRaw =
      String(p?.img ?? "").trim() ||
      String(p?.image ?? "").trim() ||
      String(p?.photo ?? "").trim();

    const photo =
      String(p?.photoDataUrl ?? "").trim() ||
      String(p?.imageDataUrl ?? "").trim();

    //best image for display 
    const bestImg = photo || imgRaw || "./img/placeholder.png";

    //expiry text shown in UI
    const rawExp = String(p?.exp ?? "").trim();
    const d = rawExp ? new Date(rawExp) : null;
    const expiryText = (d && !Number.isNaN(d.getTime()))
      ? d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" })
      : (rawExp || "—");
    //status normalization
    let status = String(p?.status ?? "").trim();
    const s = status.toLowerCase();

    if (!status) status = qty > 0 ? POST_STATUS.AVAILABLE : POST_STATUS.UNAVAILABLE;

    if (s === "discarded") status = POST_STATUS.DISCARDED;
    else if (qty <= 0 && s === "claimed") status = POST_STATUS.CLAIMED;
    else if (qty <= 0) status = POST_STATUS.UNAVAILABLE;
    else if (s === "claimed") status = POST_STATUS.CLAIMED;
    else status = POST_STATUS.AVAILABLE;

    const tagsRaw = p?.tags ?? p?.tag ?? p?.labels ?? [];
    const tags = Array.isArray(tagsRaw)
      ? tagsRaw.map((t) => String(t).trim()).filter(Boolean)
      : String(tagsRaw || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);

    const location = String(p?.location ?? p?.loc ?? p?.pickupLocation ?? "").trim();

    return {
      id: String(p?.id ?? ""),
      title: String(p?.title ?? "Untitled"),
      desc: String(p?.desc ?? ""),
      qty,
      expiryText,
      diets: Array.isArray(p?.diets) ? p.diets : [],
      category: String(p?.category ?? p?.tag ?? ""),
      tags,
      location,
      img: bestImg,
      status,
      claimedBy: p?.claimedBy ?? null,
    };
  }


  //create a cart item from a post
  function normalizeCartItemFromPost(p, qty) {
    const q = Math.max(1, Number(qty) || 1);

    //dont store base64 in cart 
    const rawImg = String(p?.img ?? "").trim();
    const safeImg = rawImg.startsWith("data:image/") ? "" : rawImg;

    return {
      id: String(p.id),
      title: String(p.title || "Item"),
      desc: String(p.desc || ""),
      img: safeImg,
      qty: q,
    };
  }


  //load posts and normalize them for UI
  function loadNormalizedPosts() {
    const raw = readPostsRaw();

    return raw.map((p) => {
      const np = normalizePost(p);
      np.category = String(p?.category ?? p?.tag ?? "").trim();
      return np;
    });
  }


  //petite vue app for food board page
  function DemoApp() {
    return {
      //normalized posts for UI
      posts: [],

      //cart array (read from storage)
      cart: [],

      //modal state
      modalOpen: false,
      selected: null,

      //active filter label
      activeFilter: "All",

      //category labels shown in UI
      categories: [
        "Fruits",
        "Vegetables",
        "Unopened And Unexpired Non-Perishables",
        "Unexpired Meat",
        "Unopened Fish",
        "Unopened Baked Goods",
        "Dairy",
      ],


      //is user signed in
      get isSignedIn() {
        return !!getSignedInEmail();
      },


      //unique diets list from all posts
      get diets() {
        const set = new Set();
        for (const p of this.posts) {
          for (const d of (p.diets || [])) set.add(d);
        }
        return Array.from(set);
      },


      //filter posts by category or diet
      get filteredPosts() {
        if (this.activeFilter === "All") return this.posts;

        const isCategory = this.categories.includes(this.activeFilter);

        return this.posts.filter((p) =>
          isCategory
            ? p.category === this.activeFilter
            : (p.diets || []).includes(this.activeFilter)
        );
      },


      //initialize app state
      init() {
        this.posts = loadNormalizedPosts();
        this.cart = readCartRaw();
        setCartCountUI(this.cart);
      },


      //set the current filter
      setFilter(label) {
        this.activeFilter = label;
      },


      //open modal for a post
      open(p) {
        this.selected = p;
        this.modalOpen = true;
        document.getElementById("postModal")?.classList.add("modal--open");
      },


      //close modal
      close() {
        this.modalOpen = false;
        this.selected = null;
        document.getElementById("postModal")?.classList.remove("modal--open");
      },


      //available qty for a post id 
      availableQty(postId) {
        const p = this.posts.find((x) => x.id === String(postId));
        return Math.max(0, Number(p?.qty ?? 0) || 0);
      },


      //qty already in cart for a post id
      inCartQty(postId) {
        const pid = String(postId);
        const it = this.cart.find((x) => String(x?.id) === pid);
        return Math.max(0, Number(it?.qty) || 0);
      },


      //remaining qty 
      remainingQty(postId) {
        const stock = this.availableQty(postId);
        const reserved = this.inCartQty(postId);
        return Math.max(0, stock - reserved);
      },


      //add 1 to cart for a post
      addOne(e, p) {
        //stop card click and link default
        e?.stopPropagation?.();
        e?.preventDefault?.();

        //require login
        const email = requireSignInOrRedirect("./demo.html");
        if (!email || !p) return;

        const pid = String(p.id);

        //dont add if post is already claimed or discarded
        const status = String(p.status || "").toLowerCase();
        if (status === "claimed") return alert("This post is already claimed.");
        if (status === "discarded") return alert("This item has been discarded.");

        //dont add if no qty remaining
        const remaining = this.remainingQty(pid);
        if (remaining <= 0) return alert("No quantity available.");

        //read latest cart from storage
        const cart = readCartRaw();
        const idx = cart.findIndex((it) => String(it?.id) === pid);

        //increase qty for this item
        const currentInCart = idx >= 0 ? (Number(cart[idx].qty) || 0) : 0;
        const nextQty = currentInCart + 1;

        //build normalized cart item
        const item = normalizeCartItemFromPost(p, nextQty);

        //upsert item
        if (idx >= 0) cart[idx] = item;
        else cart.push(item);

        //save cart
        if (!writeCartRaw(cart)) return;

        //update UI state
        this.cart = cart;
        setCartCountUI(this.cart);
      },
    };
  }


  //start petite vue after dom loads
  document.addEventListener("DOMContentLoaded", () => {
    //petite vue must be loaded before this
    if (!window.PetiteVue) {
      console.error("PetiteVue not loaded. Check the script order in demo.html.");
      return;
    }

    //mount the app
    PetiteVue.createApp({ DemoApp }).mount();
  });
})();