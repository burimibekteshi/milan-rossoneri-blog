import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

export function getFirebaseClientConfig(): FirebaseClientConfig | null {
  const apiKey = import.meta.env.PUBLIC_FIREBASE_API_KEY || '';
  const authDomain = import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN || '';
  const projectId = import.meta.env.PUBLIC_FIREBASE_PROJECT_ID || '';
  const storageBucket = import.meta.env.PUBLIC_FIREBASE_STORAGE_BUCKET || '';
  const messagingSenderId = import.meta.env.PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '';
  const appId = import.meta.env.PUBLIC_FIREBASE_APP_ID || '';
  const measurementId = import.meta.env.PUBLIC_FIREBASE_MEASUREMENT_ID || '';

  if (!apiKey || !projectId) {
    return null;
  }

  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: storageBucket || undefined,
    messagingSenderId: messagingSenderId || undefined,
    appId,
    measurementId: measurementId || undefined,
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  const config = getFirebaseClientConfig();
  if (!config) return null;

  if (!cachedApp) {
    cachedApp = getApps().length ? getApps()[0] : initializeApp(config);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }

  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}
