import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const env = import.meta.env;
// Your name, for the greeting ("Good morning, Maya"). The sidebar shows it too, or "Home" if blank.
export const SITE_NAME = env.VITE_SITE_NAME || "";
export const SITE_TITLE = SITE_NAME || "Home";

// Your personal project. Without it, everything is saved in this browser only.
export const CLOUD = !!env.VITE_FIREBASE_API_KEY;
const app = CLOUD
  ? initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    })
  : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app, env.VITE_FIRESTORE_DATABASE_ID || "(default)") : null;

// Lab Bench, read by the Work tab. A second, separate Firebase app with its own sign-in.
export const LAB_URL = (env.VITE_LAB_URL || "").replace(/\/$/, "");
export const LAB_LINKED = !!env.VITE_LAB_FIREBASE_API_KEY;
const labApp = LAB_LINKED
  ? initializeApp({
      apiKey: env.VITE_LAB_FIREBASE_API_KEY,
      authDomain: env.VITE_LAB_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_LAB_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_LAB_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_LAB_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_LAB_FIREBASE_APP_ID,
    }, "lab")
  : null;
export const labAuth = labApp ? getAuth(labApp) : null;
export const labDb = labApp ? getFirestore(labApp, env.VITE_LAB_FIRESTORE_DATABASE_ID || "default") : null;
