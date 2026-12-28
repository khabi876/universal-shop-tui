import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';

export interface FirebaseBundle {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  usingEmulators: boolean;
}

let cached: FirebaseBundle | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID);
}

/**
 * Spark-compatible Firebase client initialization.
 * Never embeds Admin SDK credentials or private keys.
 */
export function getFirebaseClient(): FirebaseBundle | null {
  if (!isFirebaseConfigured()) return null;
  if (cached) return cached;

  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
    appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
  };

  const app = getApps().length > 0 ? getApps()[0]! : initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const useEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

  if (useEmulators) {
    const authHost = (import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST as string) || '127.0.0.1:9099';
    const fsHost = (import.meta.env.VITE_FIRESTORE_EMULATOR_HOST as string) || '127.0.0.1:8080';
    const [fsHostname, fsPort] = fsHost.split(':');
    connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
    connectFirestoreEmulator(db, fsHostname || '127.0.0.1', Number(fsPort) || 8080);
  }

  cached = { app, auth, db, usingEmulators: useEmulators };
  return cached;
}
