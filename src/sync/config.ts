import type { FirebaseOptions } from 'firebase/app';

const env = import.meta.env;

/**
 * Firebase settings for Google sync, from VITE_FIREBASE_* variables (.env.local, or the
 * host's build settings). Without them the app works the same, just without sync.
 */
export const firebaseConfig: FirebaseOptions | null =
  env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID
    ? {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      }
    : null;

export const syncConfigured = firebaseConfig !== null;
