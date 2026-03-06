// ./js/cart.petite.js

//localStorage keys
const CART_KEY = "utm_cart";
const POSTS_KEY = "utm_posts_v1";
const PROFILE_KEY = "utm_profile";
const CLAIMS_KEY = "utm_claims_v1";

//claim status text
const CLAIM_STATUS = { READY: "Ready for pickup" };

//post status text
const POST_STATUS = { AVAILABLE: "Available", CLAIMED: "Claimed" };


//parse json safely so broken storage doesnt crash
function safeJsonParse(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}


//reduce posts size so localStorage doesnt get full (base64 is huge)
function shrinkPostsForStorage(posts, opts = {}) {
  //how many posts to keep
  const maxPosts = opts.maxPosts ?? 30;

  //how many newest posts keep base64 image
  const keepImagesFor = opts.keepImagesFor ?? 10;

  //keeping only first maxPosts 
  const sliced = posts.slice(0, maxPosts);

  //removing img from older posts (base64)
  for (let i = 0; i < sliced.length; i++) {
    if (i >= keepImagesFor) {
      const p = sliced[i];
      if (p && typeof p === "object") {
        delete p.photoDataUrl;
      }
    }
  }
  return sliced;
}


//reading profile from storage
function readProfile() {
  const raw = localStorage.getItem(PROFILE_KEY);
  return raw ? safeJsonParse(raw, null) : null;
}


//getting current user email 
function currentUserEmail() {
  const p = readProfile();
  const email = String(p?.email ?? "").trim().toLowerCase();
  return email || "demo@local";
}


//reading cart array from storage
function readCartRaw() {
  const raw = localStorage.getItem(CART_KEY);
  const parsed = raw ? safeJsonParse(raw, []) : [];
  return Array.isArray(parsed) ? parsed : [];
}


//writing cart array to storage
function writeCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    return true;
  } catch (e) {
    console.error("writeCart failed:", e);
    alert("Storage is full. Could not update cart.");
    return false;
  }
}


//counting total qty in cart
function countCart(cart) {
  return cart.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
}


//reading posts array from storage
function readPostsRaw() {
  const raw = localStorage.getItem(POSTS_KEY);
  const parsed = raw ? safeJsonParse(raw, []) : [];
  return Array.isArray(parsed) ? parsed : [];
}


//writing posts array to storage 
function writePostsRaw(posts) {
  const cleaned = shrinkPostsForStorage(posts, { maxPosts: 30, keepImagesFor: 10 });

  try {
    localStorage.setItem(POSTS_KEY, JSON.stringify(cleaned));
    return true;
  } catch (e) {
    console.error("writePostsRaw failed:", e);
    alert("Storage is full. Could not update posts. Use smaller images or delete old posts.");
    return false;
  }
}


//find a post by id
function findPost(postsRaw, postId) {
  return postsRaw.find((p) => String(p?.id) === String(postId)) || null;
}


//find a post index by id
function findPostIndex(postsRaw, postId) {
  return postsRaw.findIndex((p) => String(p?.id) === String(postId));
}


//get available qty for a post
function getAvailableQty(postsRaw, postId) {
  const p = findPost(postsRaw, postId);
  if (!p) return 0;

  const q = Number(p.qtyAvailable ?? p.qty ?? 0);
  return Math.max(0, q);
}


//set new qty back into the post + update status
function setPostQty(postsRaw, postId, newQty) {
  const idx = findPostIndex(postsRaw, postId);
  if (idx < 0) return false;

  const q = Math.max(0, Number(newQty) || 0);

  //keep same field name the post already uses
  if ("qtyAvailable" in (postsRaw[idx] || {})) postsRaw[idx].qtyAvailable = q;
  else postsRaw[idx].qty = q;

  //status depends on qty
  postsRaw[idx].status = q <= 0 ? POST_STATUS.CLAIMED : POST_STATUS.AVAILABLE;
  return true;
}


//mark a post as claimed (store claim id + user)
function markClaimed(postsRaw, postId, claimId, userEmail) {
  const idx = findPostIndex(postsRaw, postId);
  if (idx < 0) return false;

  postsRaw[idx].status = POST_STATUS.CLAIMED;
  postsRaw[idx].claimId = claimId;
  postsRaw[idx].claimedBy = userEmail;
  return true;
}


//remove claim info from post and recompute status
function unmarkClaimed(postsRaw, postId) {
  const idx = findPostIndex(postsRaw, postId);
  if (idx < 0) return false;

  delete postsRaw[idx].claimId;
  delete postsRaw[idx].claimedBy;

  const q = Number(postsRaw[idx]?.qtyAvailable ?? postsRaw[idx]?.qty ?? 0);
  postsRaw[idx].status = q <= 0 ? POST_STATUS.CLAIMED : POST_STATUS.AVAILABLE;
  return true;
}


//read claims array from storage
function readClaimsRaw() {
  const raw = localStorage.getItem(CLAIMS_KEY);
  const parsed = raw ? safeJsonParse(raw, []) : [];
  return Array.isArray(parsed) ? parsed : [];
}


//write claims array to storage
function writeClaimsRaw(claims) {
  try {
    localStorage.setItem(CLAIMS_KEY, JSON.stringify(claims));
    return true;
  } catch (e) {
    console.error("writeClaimsRaw failed:", e);
    alert("Storage is full. Could not save claim.");
    return false;
  }
}


//make a unique id for claim
function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}


//normalize cart item 
function normalizeCartItem(it) {
  //id should be postId or id
  const id = it?.postId ?? it?.id;

  //save small images in cart
  const rawImg = String(it?.img ?? "").trim();
  const img = rawImg.startsWith("data:image/") ? "" : rawImg;

  return {
    id: String(id ?? ""),
    title: String(it?.title ?? "Item"),
    desc: String(it?.desc ?? ""),
    img,
    qty: Math.max(1, Number(it?.qty) || 1),
  };
}


//petite vue app for cart page
function CartApp() {
  return {
    //cart items
    cart: [],

    //posts list 
    postsRaw: [],

    //total qty in cart
    get totalItems() {
      return countCart(this.cart);
    },

    //initialize app state
    init() {
      this.postsRaw = readPostsRaw();
      this.cart = readCartRaw().map(normalizeCartItem);

      //update cart qty if inventory changed
      this.clampCartToAvailability();
    },

    //save cart only
    persistCartOnly() {
      writeCart(this.cart);
    },

    //get the post for a cart item
    postFor(it) {
      return findPost(this.postsRaw, it.id);
    },

    //choose image to display for cart item
    displayImg(it) {
      //use cart img if exists (url/path)
      if (it.img) return it.img;

      //use post image 
      const p = this.postFor(it);
      const best = String(p?.photoDataUrl || p?.img || "").trim();

      //if no image return empty 
      return best || "";
    },

    //choose description to display
    displayDesc(it) {
      //use cart desc if exists
      if (it.desc) return it.desc;

      //using post desc
      const p = this.postFor(it);
      return String(p?.desc ?? "");
    },

    //how many are available for this item right now
    available(it) {
      return getAvailableQty(this.postsRaw, it.id);
    },

    //removeing out of stock items + cap qty to available
    clampCartToAvailability() {
      const next = [];

      for (const it of this.cart) {
        const avail = this.available(it);

        //remove if not available
        if (avail <= 0) continue;

        //cap qty to available qty
        const q = Math.min(Math.max(1, Number(it.qty) || 1), avail);
        next.push({ ...it, qty: q });
      }

      this.cart = next;
      this.persistCartOnly();
    },

    //increase qty by 1 
    inc(it) {
      //find item in cart
      const idx = this.cart.findIndex((x) => x.id === it.id);
      if (idx < 0) return;

      //check stock
      const avail = this.available(it);
      const cur = Number(this.cart[idx].qty) || 1;

      //stop if already at max
      if (cur >= avail) {
        alert(`Only ${avail} available for this item.`);
        return;
      }

      //update qty
      this.cart[idx].qty = cur + 1;

      //save
      this.persistCartOnly();
    },

    //decreasing from the qnt of the item
    dec(it) {
      //find the item in cart list
      const idx = this.cart.findIndex((x) => x.id === it.id);

     
      if (idx < 0) return;

      //current qty 
      const cur = Number(this.cart[idx].qty) || 1;

      //new qty after decreasing
      const next = cur - 1;

      //if qty becomes 0 remove item from cart
      if (next <= 0) {
        this.cart.splice(idx, 1);
      } else {
        //update the qty
        this.cart[idx].qty = next;
      }

      //save cart to localStorage
      this.persistCartOnly();
    },

    //remove item completely
    remove(it) {
      //find item
      const idx = this.cart.findIndex((x) => x.id === it.id);
      if (idx < 0) return;

      //remove and save
      this.cart.splice(idx, 1);
      this.persistCartOnly();
    },

    //clear all items in cart
    clearCart() {
      this.cart = [];
      this.persistCartOnly();
    },

    //claim items needs to validate stock, create claims, reduce inventory
    claimNow() {
      //no items
      if (this.cart.length === 0) {
        alert("Your cart is empty.");
        return;
      }

      //fresh posts snapshot 
      const posts = readPostsRaw();

      //the user that is claiming
      const userEmail = currentUserEmail();

      //validate all items first 
      for (const it of this.cart) {
        const avail = getAvailableQty(posts, it.id);
        const want = Math.max(1, Number(it.qty) || 1);

        if (avail <= 0) {
          alert(`"${it.title}" is no longer available.`);
          return;
        }
        if (want > avail) {
          alert(`"${it.title}" only has ${avail} available.`);
          return;
        }
      }

      //claim timestamp
      const createdAt = new Date().toISOString();

      //existing claims list
      const claimsExisting = readClaimsRaw();

      //new claims to add
      const claimsToAdd = [];

      //make one claim per cart item
      for (const it of this.cart) {
        const claimId = makeId();
        const p = findPost(posts, it.id);

        //make claim img smaller in size
        const rawImg = String(p?.img ?? it.img ?? "").trim();
        const safeImg = rawImg.startsWith("data:image/") ? "" : rawImg;

        //qty wanted
        const want = Math.max(1, Number(it.qty) || 1);

        //qty available
        const avail = getAvailableQty(posts, it.id);

        //qty remaining after claim
        const remaining = avail - want;

        //item stored inside claim
        const claimItem = {
          postId: String(it.id),
          title: String(p?.title ?? it.title ?? "Item"),
          desc: String(p?.desc ?? it.desc ?? ""),
          img: safeImg,
          qty: want,
          exp: String(p?.exp ?? ""),
          loc: String(p?.loc ?? ""),
          time: String(p?.time ?? ""),
        };

        //claim record (one item per claim)
        claimsToAdd.push({
          id: claimId,
          userEmail,
          createdAt,
          status: CLAIM_STATUS.READY,
          items: [claimItem],
        });

        //update post inventory
        setPostQty(posts, it.id, remaining);

        //update claim markers on the post
        if (remaining <= 0) markClaimed(posts, it.id, claimId, userEmail);
        else unmarkClaimed(posts, it.id);
      }

      //newest claims first
      const mergedClaims = [...claimsToAdd.reverse(), ...claimsExisting];

      //save (posts -> claims -> cart)
      if (!writePostsRaw(posts)) return;
      if (!writeClaimsRaw(mergedClaims)) return;
      if (!writeCart([])) return;

      //clear state and go to claims page
      this.cart = [];
      window.location.href = "./claims.html";
    },
  };
}


//start petite vue after dom loads
document.addEventListener("DOMContentLoaded", () => {
  //petite vue must be loaded before this
  if (!window.PetiteVue) {
    console.error("PetiteVue not loaded. Check script order in cart.html.");
    return;
  }

  //mount the app
  PetiteVue.createApp({ CartApp }).mount();
});