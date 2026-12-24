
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

// ADMIN UID
const ADMIN_UID = "AEImZvntkqe8pmlibKtjMgeqt823";

let currentUser = null;
let allProducts = [];

// SAFE HTML
function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function message(id, text) {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
}

// MENU
window.toggleMenu = function () {
  document.getElementById("menu")?.classList.toggle("active");
};

// REGISTER
window.registerUser = async function () {
  const name = document.getElementById("regName").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const password = document.getElementById("regPassword").value;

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
      role: "seller",
      createdAt: serverTimestamp()
    });

    message("authMessage", "অ্যাকাউন্ট তৈরি হয়েছে!");
  } catch (error) {
    message("authMessage", error.message);
  }
};

// LOGIN
window.loginUser = async function () {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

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

  if (user) {
    message("userInfo", "লগইন করা হয়েছে: " + user.email);
    await loadShops();
    await loadProducts();
    await loadDashboard();
    await loadCustomerOrders();
    await loadSellerOrders();
  } else {
    message("userInfo", "আপনি লগইন করেননি।");
    message("dashboardInfo", "ড্যাশবোর্ড দেখতে লগইন করুন।");
  }
});

// CREATE SHOP SLUG
function makeSlug(name) {
  return name
    .toLowerCase()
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

  const name = document.getElementById("shopName").value.trim();
  const slug = makeSlug(name);

  if (!name || !slug) {
    message("shopMessage", "দোকানের নাম ইংরেজি অক্ষরে লিখুন।");
    return;
  }

  try {
    const shopRef = doc(db, "shops", slug);
    const existing = await getDoc(shopRef);

    if (existing.exists()) {
      message("shopMessage", "এই দোকানের URL আগে থেকেই ব্যবহৃত হচ্ছে।");
      return;
    }

    await setDoc(shopRef, {
      name,
      slug,
      ownerId: currentUser.uid,
      status: "active",
      createdAt: serverTimestamp()
    });

    message("shopMessage", "আপনার দোকান তৈরি হয়েছে এবং Active!");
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

    if (snapshot.empty) {
      box.textContent = "এখনো কোনো দোকান তৈরি হয়নি।";
      return;
    }

    box.innerHTML = "";

    snapshot.forEach(item => {
      const shop = item.data();

      const card = document.createElement("div");
      card.className = "shop-card";

      const heading = document.createElement("h3");
      heading.textContent = shop.name;

      const status = document.createElement("p");
      status.textContent = "Active Shop";

      const link = document.createElement("p");
      link.textContent = "Shop URL: /shop/" + shop.slug;

      card.append(heading, status, link);
      box.appendChild(card);
    });
  } catch (error) {
    box.textContent = "দোকান লোড করা যায়নি: " + error.message;
  }
}

// GET SELLER SHOP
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

  try {
    const shop = await getMyShop();

    if (!shop) {
      message("productMessage", "আগে নিজের দোকান তৈরি করুন।");
      return;
    }

    const name = document.getElementById("productName").value.trim();
    const price = Number(document.getElementById("productPrice").value);
    const image = document.getElementById("productImage").value.trim();
    const description =
      document.getElementById("productDescription").value.trim();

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
        where("shopId", "==", shopDoc.id)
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
    title.textContent = product.name;

    const price = document.createElement("p");
    price.textContent = "৳ " + product.price;

    const description = document.createElement("p");
    description.textContent = product.description || "";

    const orderButton = document.createElement("button");
    orderButton.textContent = "অর্ডার করুন";
    orderButton.addEventListener("click", () => {
      window.placeOrder(product.id);
    });

    card.append(title, price, description, orderButton);
    box.appendChild(card);
  });
}

// SEARCH
window.searchProducts = function () {
  const term = document.getElementById("searchInput")
    .value.trim().toLowerCase();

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
    const productRef = doc(db, "products", productId);
    const productSnap = await getDoc(productRef);

    if (!productSnap.exists()) {
      alert("পণ্যটি আর পাওয়া যাচ্ছে না।");
      return;
    }

    const product = productSnap.data();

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
  const box = document.getElementById("orderList");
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
        order.productName + " — ৳" + order.price +
        " — " + order.status;
      box.appendChild(row);
    });
  } catch (error) {
    box.textContent = error.message;
  }
}

// SELLER ORDERS
async function loadSellerOrders() {
  const box = document.getElementById("sellerOrderList");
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
        order.productName + " — ৳" + order.price +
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

// UPDATE ORDER STATUS
window.updateOrder = async function (orderId, status) {
  const allowed = [
    "Pending", "Processing", "Shipped",
    "Delivered", "Cancelled"
  ];

  if (!allowed.includes(status)) return;

  try {
    await updateDoc(doc(db, "orders", orderId), {
      status
    });

    alert("অর্ডারের অবস্থা আপডেট হয়েছে।");
    await loadSellerOrders();
  } catch (error) {
    alert("আপডেট করা যায়নি: " + error.message);
  }
};

// DASHBOARD
async function loadDashboard() {
  const box = document.getElementById("dashboardInfo");
  if (!box) return;

  if (!currentUser) {
    box.textContent = "ড্যাশবোর্ড দেখতে লগইন করুন।";
    return;
  }

  try {
    const shop = await getMyShop();

    if (!shop) {
      box.textContent = "আপনার এখনো কোনো দোকান নেই। দোকান খুলুন।";
      return;
    }

    box.innerHTML = "";

    const heading = document.createElement("h3");
    heading.textContent = shop.name;

    const status = document.createElement("p");
    status.textContent = "Shop Status: " + shop.status;

    const link = document.createElement("p");
    link.textContent = "Shop URL: /shop/" + shop.slug;

    box.append(heading, status, link);
  } catch (error) {
    box.textContent = error.message;
  }
}
