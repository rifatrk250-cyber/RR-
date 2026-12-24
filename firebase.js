// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBTrehWEgy6DhklI8bBu93R3ZcXQeQki38",
  authDomain: "devil-ecommerce.firebaseapp.com",
  databaseURL: "https://devil-ecommerce-default-rtdb.firebaseio.com",
  projectId: "devil-ecommerce",
  storageBucket: "devil-ecommerce.firebasestorage.app",
  messagingSenderId: "595869549087",
  appId: "1:595869549087:web:49b85f0f61dfbe17eb0b2a",
  measurementId: "G-0MLE7KJWDC"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
