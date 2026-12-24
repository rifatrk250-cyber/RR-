
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const ADMIN_UID = "AEImZvntkqe8pmlibKtjMgeqt823";

let currentUser = null;
let currentRole = "customer";
let allProducts = [];

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// MESSAGE
function message(id, text) {
  const aliases = {
    dashboardInfo: "dashboardData",
    orderList: "myOrders",
    sellerOrderList: "sellerOrders"
  };

  const targetId = aliases[id] || id;
  let element = document.getElementById(targetId);

  if (!element) {
    element = document.createElement("p");
    element.id = targetId;

    const sections = {
      authMessage: "#account .panel",
      userInfo: "#account .panel",
      shopMessage: "#seller .panel",
      productMessage: "#add-product .panel",
      dashboardInfo: "#dashboardData",
      orderList: "#myOrders",
      sellerOrderList: "#sellerOrders"
    };

    const parent = document.querySelector(sections[id] || "");
    if (parent) parent.appendChild(element);
  }

  if (element) element.textContent = text;
}

// MENU
window.toggleMenu = function () {
  const menu = document.getElementById("menu");
  const button = document.getElementById("menuButton");

  menu?.classList.toggle("menu-open");

  button?.setAttribute(
    "aria-expanded",
    menu?.classList.contains("menu-open") ? "true" : "false"
  );
};

// REGISTER
window.registerUser = async function () {
  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const role = document.getElementById("role").value;

  if (!name || !email || password.length < 6) {
    message("authMessage", "নাম, ইমেইল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।");
    return;
  }

  try {
    const result = await createUserWithEmailAndPassword(
      auth, email, password
    );

    await setDoc(doc(db, "users", result.user.uid), {
      name,
      email,
      role,
      createdAt: serverTimestamp()
    });

    currentRole = role;
    message("authMessage", "অ্যাকাউন্ট তৈরি হয়েছে!");
  } catch (error) {
    message("authMessage", error.message);
  }
};

// LOGIN
window.loginUser = async function () {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  if (!email || !password) {
    message("authMessage", "ইমেইল ও পাসওয়ার্ড লিখুন।");
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
    message("authMessage", "লগইন সফল হয়েছে!");
  } catch (error) {
    message("authMessage", error.message);
  }
};

// LOGOUT
window.logoutUser = async function () {
  try {
    await signOut(auth);
    message("authMessage", "লগআউট হয়েছে।");
  } catch (error) {
    message("authMessage", error.message);
  }
};

// AUTH STATE
onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (!user) {
    currentRole = "customer";
    message("userInfo", "আপনি লগইন করেননি।");
    message("dashboardInfo", "ড্যাশবোর্ড দেখতে লগইন করুন।");
    return;
  }

  message("userInfo", "লগইন করা হয়েছে: " + user.email);

  try {
    const userSnap = await getDoc(doc(db, "users", user.uid));

    if (userSnap.exists()) {
      currentRole = userSnap.data().role || "customer";
    }

    await loadShops();
    await loadProducts();
    await loadDashboard();
    await loadCustomerOrders();
    await loadSellerOrders();

  } catch (error) {
    console.error("Account loading error:", error);
  }
});

// SHOP SLUG
function makeSlug(name) {
  return name.toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// CREATE SHOP
window.createShop = async function () {
  if (!currentUser) {
    message("shopMessage", "প্রথমে লগইন করুন।");
    return;
  }

  if (currentUser.uid === ADMIN_UID) {
    message("shopMessage", "Admin অ্যাকাউন্ট দিয়ে দোকান খোলা যাবে না।");
    return;
  }

  if (currentRole !== "seller") {
    message("shopMessage", "দোকান খুলতে Seller অ্যাকাউন্ট ব্যবহার করুন।");
    return;
  }

  const name = document.getElementById("shopName").value.trim();
  const description = document.getElementById("shopDescription").value.trim();
  const slug = makeSlug(name);

  if (!name || !slug) {
    message("shopMessage", "দোকানের নাম ইংরেজি অক্ষরে লিখুন।");
    return;
  }

  try {
    const shopRef = doc(db, "shops", slug);
    const existing = await getDoc(shopRef);

    if (existing.exists()) {
      message("shopMessage", "এই দোকানের নাম আগে থেকেই ব্যবহৃত হচ্ছে।");
      return;
    }

    const myShop = await getMyShop();

    if (myShop) {
      message("shopMessage", "আপনার ইতিমধ্যে একটি দোকান আছে।");
      return;
    }

    await setDoc(shopRef, {
      name,
      slug,
      description,
      ownerId: currentUser.uid,
      status: "active",
      createdAt: serverTimestamp()
    });

    message("shopMessage", "আপনার দোকান তৈরি হয়েছে!");

    await loadShops();
    await loadDashboard();

  } catch (error) {
    message("shopMessage", error.message);
  }
};

// LOAD SHOPS
async function loadShops() {
  const box = document.getElementById("shopList");
  if (!box) return;

  try {
    const q = query(
      collection(db, "shops"),
      where("status", "==", "active")
    );

    const snapshot = await getDocs(q);
    box.innerHTML = "";

    if (snapshot.empty) {
      box.textContent = "এখনো কোনো দোকান তৈরি হয়নি।";
      return;
    }

    snapshot.forEach(item => {
      const shop = item.data();

      const card = document.createElement("div");
      card.className = "shop-card";

      const heading = document.createElement("h3");
      heading.textContent = shop.name || "দোকান";

      const description = document.createElement("p");
      description.textContent = shop.description || "";

      const status = document.createElement("p");
      status.textContent = "Active Shop";

      card.append(heading, description, status);
      box.appendChild(card);
    });

  } catch (error) {
    box.textContent = "দোকান লোড করা যায়নি: " + error.message;
  }
}

// GET MY SHOP
async function getMyShop() {
  if (!currentUser) return null;

  const q = query(
    collection(db, "shops"),
    where("ownerId", "==", currentUser.uid),
    where("status", "==", "active")
  );

  const snapshot = await getDocs(q);

  return snapshot.empty ? null : {
    id: snapshot.docs[0].id,
    ...snapshot.docs[0].data()
  };
}

// ADD PRODUCT
window.addProduct = async function () {
  if (!currentUser) {
    message("productMessage", "প্রথমে লগইন করুন।");
    return;
  }

  if (currentRole !== "seller") {
    message("productMessage", "পণ্য আপলোড করতে Seller অ্যাকাউন্ট ব্যবহার করুন।");
    return;
  }

  try {
    const shop = await getMyShop();

    if (!shop) {
      message("productMessage", "আগে নিজের দোকান তৈরি করুন।");
      return;
    }

    const name = document.getElementById("productName").value.trim();
    const price = Number(document.getElementById("productPrice").value);
    const image = document.getElementById("productImage").value.trim();
    const description = document.getElementById("productDescription").value.trim();

    if (!name || !Number.isFinite(price) || price <= 0) {
      message("productMessage", "সঠিক পণ্যের নাম ও দাম দিন।");
      return;
    }

    if (image && !/^https?:\/\//i.test(image)) {
      message("productMessage", "সঠিক ছবির URL দিন।");
      return;
    }

    await addDoc(collection(db, "products"), {
      name,
      price,
      image,
      description,
      sellerId: currentUser.uid,
      shopId: shop.id,
      status: "active",
      createdAt: serverTimestamp()
    });

    message("productMessage", "পণ্য প্রকাশ করা হয়েছে!");

    document.getElementById("productName").value = "";
    document.getElementById("productPrice").value = "";
    document.getElementById("productImage").value = "";
    document.getElementById("productDescription").value = "";

    await loadProducts();

  } catch (error) {
    message("productMessage", error.message);
  }
};

// LOAD PRODUCTS
async function loadProducts() {
  const box = document.getElementById("productList");
  if (!box) return;

  try {
    const shops = await getDocs(query(
      collection(db, "shops"),
      where("status", "==", "active")
    ));

    const results = [];

    for (const shopDoc of shops.docs) {
      const products = await getDocs(query(
        collection(db, "products"),
        where("shopId", "==", shopDoc.id),
        where("status", "==", "active")
      ));

      products.forEach(productDoc => {
        results.push({
          id: productDoc.id,
          ...productDoc.data()
        });
      });
    }

    allProducts = results;
    displayProducts(allProducts);

  } catch (error) {
    box.textContent = "পণ্য লোড করা যায়নি: " + error.message;
  }
}

// DISPLAY PRODUCTS
function displayProducts(products) {
  const box = document.getElementById("productList");
  if (!box) return;

  box.innerHTML = "";

  if (!products.length) {
    box.textContent = "কোনো পণ্য পাওয়া যায়নি।";
    return;
  }

  products.forEach(product => {
    const card = document.createElement("div");
    card.className = "product-card";

    if (product.image) {
      const img = document.createElement("img");
      img.src = product.image;
      img.alt = product.name || "Product";
      img.loading = "lazy";
      img.onerror = () => img.remove();
      card.appendChild(img);
    }

    const title = document.createElement("h3");
    title.textContent = product.name || "পণ্য";

    const price = document.createElement("p");
    price.textContent = "৳ " + product.price;

    const description = document.createElement("p");
    description.textContent = product.description || "";

    const button = document.createElement("button");
    button.textContent = "অর্ডার করুন";
    button.addEventListener("click", () => {
      window.placeOrder(product.id);
    });

    card.append(title, price, description, button);
    box.appendChild(card);
  });
}

// SEARCH
window.searchProducts = function () {
  const term = document.getElementById("searchInput").value
    .trim().toLowerCase();

  displayProducts(allProducts.filter(product =>
    (product.name || "").toLowerCase().includes(term)
  ));
};

// PLACE ORDER
window.placeOrder = async function (productId) {
  if (!currentUser) {
    alert("অর্ডার করতে প্রথমে লগইন করুন।");
    return;
  }

  try {
    const productSnap = await getDoc(doc(db, "products", productId));

    if (!productSnap.exists()) {
      alert("পণ্যটি পাওয়া যাচ্ছে না।");
      return;
    }

    const product = productSnap.data();

    if (product.status !== "active") {
      alert("পণ্যটি বর্তমানে পাওয়া যাচ্ছে না।");
      return;
    }

    if (product.sellerId === currentUser.uid) {
      alert("নিজের পণ্য নিজে অর্ডার করা যাবে না।");
      return;
    }

    await addDoc(collection(db, "orders"), {
      customerId: currentUser.uid,
      sellerId: product.sellerId,
      shopId: product.shopId,
      productId,
      productName: product.name,
      price: product.price,
      status: "Pending",
      createdAt: serverTimestamp()
    });

    alert("আপনার অর্ডার গ্রহণ করা হয়েছে!");

    await loadCustomerOrders();
    await loadSellerOrders();

  } catch (error) {
    alert("অর্ডার করা যায়নি: " + error.message);
  }
};

// CUSTOMER ORDERS
async function loadCustomerOrders() {
  const box = document.getElementById("myOrders");
  if (!box || !currentUser) return;

  try {
    const q = query(
      collection(db, "orders"),
      where("customerId", "==", currentUser.uid)
    );

    const snapshot = await getDocs(q);
    box.innerHTML = "";

    if (snapshot.empty) {
      box.textContent = "আপনার কোনো অর্ডার নেই।";
      return;
    }

    snapshot.forEach(item => {
      const order = item.data();
      const row = document.createElement("p");

      row.textContent =
        (order.productName || "পণ্য") +
        " — ৳" + order.price +
        " — " + order.status;

      box.appendChild(row);
    });

  } catch (error) {
    box.textContent = error.message;
  }
}

// SELLER ORDERS
async function loadSellerOrders() {
  const box = document.getElementById("sellerOrders");
  if (!box || !currentUser) return;

  try {
    const q = query(
      collection(db, "orders"),
      where("sellerId", "==", currentUser.uid)
    );

    const snapshot = await getDocs(q);
    box.innerHTML = "";

    if (snapshot.empty) {
      box.textContent = "এখনো কোনো ক্রেতার অর্ডার নেই।";
      return;
    }

    snapshot.forEach(item => {
      const order = item.data();

      const card = document.createElement("div");
      card.className = "order-card";

      const title = document.createElement("p");
      title.textContent =
        (order.productName || "পণ্য") +
        " — ৳" + order.price +
        " — " + order.status;

      const select = document.createElement("select");

      ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"]
        .forEach(status => {
          const option = document.createElement("option");
          option.value = status;
          option.textContent = status;
          option.selected = order.status === status;
          select.appendChild(option);
        });

      select.addEventListener("change", () => {
        window.updateOrder(item.id, select.value);
      });

      card.append(title, select);
      box.appendChild(card);
    });

  } catch (error) {
    box.textContent = error.message;
  }
}

// UPDATE ORDER
window.updateOrder = async function (orderId, status) {
  const allowed = [
    "Pending", "Processing", "Shipped",
    "Delivered", "Cancelled"
  ];

  if (!allowed.includes(status)) return;

  try {
    await updateDoc(doc(db, "orders", orderId), { status });

    alert("অর্ডারের অবস্থা আপডেট হয়েছে!");
    await loadSellerOrders();

  } catch (error) {
    alert("আপডেট করা যায়নি: " + error.message);
  }
};

// DASHBOARD
async function loadDashboard() {
  const box = document.getElementById("dashboardData");
  if (!box) return;

  if (!currentUser) {
    box.textContent = "ড্যাশবোর্ড দেখতে লগইন করুন।";
    return;
  }

  try {
    const shop = await getMyShop();

    box.innerHTML = "";

    if (!shop) {
      box.textContent = "আপনার এখনো কোনো দোকান নেই। দোকান খুলুন।";
      return;
    }

    const heading = document.createElement("h3");
    heading.textContent = shop.name;

    const status = document.createElement("p");
    status.textContent = "Shop Status: " + shop.status;

    const description = document.createElement("p");
    description.textContent = shop.description || "";

    box.append(heading, status, description);

  } catch (error) {
    box.textContent = error.message;
  }
}

// HTML BUTTON ACCESS
window.loadDashboard = loadDashboard;
window.loadMyOrders = loadCustomerOrders;
window.loadSellerOrders = loadSellerOrders;
