// Firebase glue: Google sign-in (kept signed in per device) + Firestore sessions/{date}.
// The SDK loads from the official gstatic ESM CDN (no bundler); sw.js caches those files.
import { FIREBASE_CONFIG, FIREBASE_VERSION, SELF_HOSTED_AUTH_HOSTS } from "./config.js";

const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
let A, F, auth, db;
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const selfHosted = () => SELF_HOSTED_AUTH_HOSTS.includes(location.hostname);

export function describeError(e) {
  const code = e?.code || "";
  if (code === "permission-denied") return "This account isn't allowed to do that.";
  if (code === "auth/unauthorized-domain") return `${location.hostname} isn't an authorized sign-in domain in Firebase.`;
  if (code === "auth/network-request-failed" || code === "unavailable") return "You're offline. Your answers are saved on this device and will upload when you're back online.";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "";
  return e?.message || String(e);
}

export function createFirebaseBackend() {
  return {
    async init(onAuth, onError) {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`), import(`${CDN}/firebase-firestore.js`),
      ]);
      A = authMod; F = fsMod;
      const app = appMod.initializeApp({ ...FIREBASE_CONFIG, authDomain: selfHosted() ? location.hostname : FIREBASE_CONFIG.authDomain });
      auth = A.initializeAuth(app, {
        persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence],
        popupRedirectResolver: A.browserPopupRedirectResolver,
      });
      // Offline cache so answers written without a connection upload later.
      try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }); } catch { db = F.getFirestore(app); }
      A.getRedirectResult(auth).catch((e) => onError?.(describeError(e)));
      A.onAuthStateChanged(auth, (u) => onAuth(u ? { email: u.email, name: u.displayName, photoURL: u.photoURL || null, verified: u.emailVerified } : null));
    },
    async signIn() {
      const provider = new A.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      if (isStandalone() && selfHosted()) return A.signInWithRedirect(auth, provider);
      try {
        await A.signInWithPopup(auth, provider);
      } catch (e) {
        if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment", "auth/web-storage-unsupported"].includes(e.code)) {
          return A.signInWithRedirect(auth, provider);
        }
        const msg = describeError(e);
        if (msg) throw new Error(msg);
      }
    },
    signOut: () => A.signOut(auth),
    async listSessions() {
      const snap = await F.getDocs(F.collection(db, "sessions"));
      return snap.docs.map((d) => d.data());
    },
    // Resolves once the write is in the local cache; it syncs to the server in the background.
    saveSession(s) {
      return F.setDoc(F.doc(db, "sessions", s.date), s);
    },
  };
}
