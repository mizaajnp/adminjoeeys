import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

let clientApp: FirebaseApp | undefined;
let clientAuth: Auth | undefined;

export function getClientApp(): FirebaseApp {
  if (typeof window === "undefined") {
    // Return dummy or existing on server if called
    if (!getApps().length) {
      clientApp = initializeApp(firebaseConfig, "client-app");
    } else {
      clientApp = getApps()[0];
    }
    return clientApp;
  }

  if (!getApps().length) {
    clientApp = initializeApp(firebaseConfig);
  } else {
    clientApp = getApp();
  }
  return clientApp;
}

export function getClientAuth(): Auth {
  if (!clientAuth) {
    clientAuth = getAuth(getClientApp());
  }
  return clientAuth;
}
