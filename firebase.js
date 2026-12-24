import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBTrehWEgy6DhklI8bBu93R3ZcXQeQki38",
  authDomain: "devil-ecommerce.firebaseapp.com",
  projectId: "devil-ecommerce",
  storageBucket: "devil-ecommerce.firebasestorage.app",
  messagingSenderId: "595869549087",
  appId: "1:595869549087:web:49b85f0f61dfbe17eb0b2a",
  measurementId: "G-0MLE7KJWDC"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
