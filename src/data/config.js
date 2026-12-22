const env = import.meta.env;

// Local testing against the Firebase emulators, in `npm run dev` only:
// http://127.0.0.1:8000/?emulator=admin@example.com
export const emulatorUser = env.DEV ? new URLSearchParams(location.search).get("emulator") : null;

const values = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID
};

function readConfig() {
  if (emulatorUser) return { apiKey: "demo", projectId: "demo-giapha", authDomain: "demo-giapha.firebaseapp.com" };
  const trimmed = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value?.trim()]));
  return Object.values(trimmed).every(Boolean) ? trimmed : null;
}

export const firebaseConfig = readConfig();
