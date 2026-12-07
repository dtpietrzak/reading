// Firebase web config for project reading-davidp. These values are public identifiers, not secrets;
// access is enforced by firestore.rules. The browser key is also restricted to this site's domains.
export const FIREBASE_VERSION = "13.4.0";
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA3rfzo2c4cJYNCxtsx1YkcP8sV42psOws",
  authDomain: "reading-davidp.firebaseapp.com",
  projectId: "reading-davidp",
  storageBucket: "reading-davidp.firebasestorage.app",
  messagingSenderId: "1022357431002",
  appId: "1:1022357431002:web:07433bff37e5babe41fbe3",
};
// On the live site the sign-in helpers are self-hosted under /__/auth (scripts/sync-auth-helpers.sh).
export const SELF_HOSTED_AUTH_HOSTS = ["reading.davidp.dev"];

// ---- Who can use the app. Keep these in sync with firestore.rules (a test checks it). ----
// The student takes the daily sessions. Parents see the report.
// Swap (see README): STUDENT_EMAIL = son's Google email, and add Sydney back to PARENT_EMAILS.
export const STUDENT_EMAIL = "sydneycathleen1@gmail.com";
export const PARENT_EMAILS = ["dtpietrzak@gmail.com"];

/** "student" | "parent" | "none" for a signed-in Google account. */
export function roleFor(email, verified = true) {
  if (!email || !verified) return "none";
  const e = String(email).toLowerCase();
  if (e === STUDENT_EMAIL.toLowerCase()) return "student";
  if (PARENT_EMAILS.some((p) => p.toLowerCase() === e)) return "parent";
  return "none";
}
