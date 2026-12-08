/**
 * Firebase app/auth/Firestore bootstrap — single shared instance for the
 * whole app. Config values below are public-safe (they identify the
 * project, not a secret); what actually secures the data is the
 * Firestore security rules, which restrict every chartLinks read/write
 * to the signed-in browser's own uid.
 *
 * Anonymous Auth (not a real login/sign-up flow) is what gives each
 * browser a stable uid to scope chartLinks documents by, with no
 * sign-in UI needed. Runs on the free Spark plan — no linked card.
 *
 * Vite (not Next.js) builds this project, so config comes from
 * import.meta.env.VITE_* — only vars prefixed VITE_ are exposed to
 * browser code — rather than process.env.NEXT_PUBLIC_*.
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  signInAnonymously,
  onAuthStateChanged,
  type Auth,
} from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  setLogLevel,
  type Firestore,
} from "firebase/firestore";

// Suppress Firestore SDK internal connection state warnings (e.g. offline fallback warnings in iframe/sandboxes)
try {
  setLogLevel("silent");
} catch {
  // non-blocking
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let app: FirebaseApp | undefined;
let authInstance: Auth | undefined;
let dbInstance: Firestore | undefined;

function getFirebaseApp(): FirebaseApp {
  if (!app) {
    app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  }
  return app;
}

/**
 * Shared Firestore instance.
 * Uses memoryLocalCache and experimentalForceLongPolling to prevent
 * WebChannel stream disconnects ("Could not reach Cloud Firestore backend")
 * and IndexedDB lockups in sandboxed iframes/browsers.
 */
export function getDb(): Firestore {
  if (!dbInstance) {
    const fbApp = getFirebaseApp();
    try {
      dbInstance = initializeFirestore(fbApp, {
        localCache: memoryLocalCache(),
        experimentalForceLongPolling: true,
      });
    } catch {
      dbInstance = getFirestore(fbApp);
    }
  }
  return dbInstance;
}

/**
 * Auth instance configured with browserLocalPersistence (localStorage),
 * session, and memory persistence.
 * Avoids indexedDBLocalPersistence which throws "Database is closing"
 * when pagehide or tab visibility events fire in iframes/background tabs.
 */
function getAuthInstance(): Auth {
  if (!authInstance) {
    const fbApp = getFirebaseApp();
    try {
      authInstance = initializeAuth(fbApp, {
        persistence: [browserLocalPersistence, browserSessionPersistence, inMemoryPersistence],
      });
    } catch {
      authInstance = getAuth(fbApp);
    }
  }
  return authInstance;
}

const OFFLINE_UID_KEY = "cpr-firebase-offline-uid";

function getOfflineFallbackUid(): string {
  try {
    const stored = localStorage.getItem(OFFLINE_UID_KEY);
    if (stored) return stored;
    const generated = "anon-" + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
    localStorage.setItem(OFFLINE_UID_KEY, generated);
    return generated;
  } catch {
    return "anon-session-fallback";
  }
}

let signInPromise: Promise<string> | null = null;
let resolvedUid: string | null = null;
let lastAuthError = "";

/** Most recent Firebase anonymous sign-in failure (e.g. "auth/unauthorized-domain"), or "". */
export function getLastAuthError(): string {
  return lastAuthError;
}

function describeAuthError(e: unknown): string {
  if (e && typeof e === "object") {
    const code = (e as { code?: unknown }).code;
    const message = (e as { message?: unknown }).message;
    if (typeof code === "string" && code) return code;
    if (typeof message === "string" && message) return message;
  }
  return String(e);
}

/**
 * Ensures the current browser has a signed-in (anonymous) Firebase user
 * and resolves with its uid. Safe to call repeatedly — concurrent/
 * repeated calls reuse the same in-flight or completed sign-in.
 * If offline or backend unreachable, resolves with a stable local anonymous uid
 * so the application continues to work. That fallback uid is NOT cached as the
 * session uid: the next call retries real sign-in, so "Refresh charts" can recover.
 */
export function ensureSignedIn(): Promise<string> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("ensureSignedIn can only run in the browser"));
  }

  const auth = getAuthInstance();

  // Once a REAL uid has been used, keep using it for this browser session. A late
  // Firebase auth result must not redirect reads/writes to another path.
  if (resolvedUid) return Promise.resolve(resolvedUid);

  if (auth.currentUser?.uid) {
    resolvedUid = auth.currentUser.uid;
    lastAuthError = "";
    return Promise.resolve(resolvedUid);
  }

  if (signInPromise) return signInPromise;

  const attempt = new Promise<string>((resolve) => {
    let settled = false;
    const finish = (uid: string, real: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      if (real) {
        resolvedUid = uid;
        lastAuthError = "";
      }
      resolve(uid);
    };

    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (user?.uid) finish(user.uid, true);
      },
      (e) => {
        lastAuthError = describeAuthError(e);
        finish(getOfflineFallbackUid(), false);
      }
    );

    signInAnonymously(auth)
      .then((cred) => {
        if (cred.user?.uid) finish(cred.user.uid, true);
      })
      .catch((e) => {
        lastAuthError = describeAuthError(e);
        finish(getOfflineFallbackUid(), false);
      });

    // Safety timeout so downstream callers never hang on a stalled network.
    const timer = setTimeout(() => {
      if (!lastAuthError) lastAuthError = "timeout: sign-in did not finish in 8s";
      finish(getOfflineFallbackUid(), false);
    }, 8000);
  });

  signInPromise = attempt;
  // Always clear the in-flight promise once settled so a failed attempt is retried next call.
  const clear = () => {
    if (signInPromise === attempt) signInPromise = null;
  };
  attempt.then(clear, clear);

  return attempt;
}

/**
 * Owner id stamped on / queried from chartLinks docs.
 *
 * If VITE_CHART_SYNC_ID is set at build time, every browser uses that fixed id,
 * so saved chart links survive clearing browser data (which wipes the anonymous
 * Firebase uid). Otherwise it falls back to the per-browser anonymous uid.
 * Either way the browser still signs in anonymously first, so Firestore rules
 * that require request.auth != null are satisfied.
 */
export async function getChartOwnerId(): Promise<string> {
  const authUid = await ensureSignedIn();
  const sync = String(import.meta.env.VITE_CHART_SYNC_ID ?? "").trim();
  return sync || authUid;
}
