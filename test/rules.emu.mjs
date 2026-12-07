// Firestore security rules tests. Needs Java (for the emulator): npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, getDocs, collection } from "firebase/firestore";
import { STUDENT_EMAIL, PARENT_EMAILS } from "../public/js/config.js";
import { chicagoDate, newSession } from "../public/js/logic.js";

let env;
const today = chicagoDate();
const google = (email, extra = {}) => ({ email, email_verified: true, firebase: { sign_in_provider: "google.com" }, ...extra });
const as = (uid, token) => env.authenticatedContext(uid, token).firestore();
const student = () => as("s", google(STUDENT_EMAIL));
const parent = () => as("p", google(PARENT_EMAILS[0]));
const fresh = (over = {}) => ({ ...newSession(today, 1, Date.now()), ...over });

before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({ projectId: "demo-reading", firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) } });
});
after(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

test("student can create, update and read today's session", async () => {
  const db = student();
  await assertSucceeds(setDoc(doc(db, "sessions", today), fresh()));
  await assertSucceeds(setDoc(doc(db, "sessions", today), fresh({ answers: { "d001-s1-q1": 2 }, step: 1, startedAt: (await getDoc(doc(db, "sessions", today))).data().startedAt })));
  await assertSucceeds(getDocs(collection(db, "sessions")));
});

test("parents can read but not write", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "sessions", today), fresh()));
  const db = parent();
  await assertSucceeds(getDoc(doc(db, "sessions", today)));
  await assertSucceeds(getDocs(collection(db, "sessions")));
  await assertFails(setDoc(doc(db, "sessions", today), fresh()));
});

test("strangers, unverified, non-Google and signed-out users get nothing", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "sessions", today), fresh()));
  for (const db of [
    as("x", google("someone@gmail.com")),
    as("u", google(STUDENT_EMAIL, { email_verified: false })),
    as("pw", { email: STUDENT_EMAIL, email_verified: true, firebase: { sign_in_provider: "password" } }),
    env.unauthenticatedContext().firestore(),
  ]) {
    await assertFails(getDoc(doc(db, "sessions", today)));
    await assertFails(setDoc(doc(db, "sessions", today), fresh()));
  }
});

test("finished sessions are locked, and nobody can delete", async () => {
  const db = student();
  const s = fresh({ finishedAt: Date.now(), step: 3, score: 6, total: 8 });
  await assertSucceeds(setDoc(doc(db, "sessions", today), s));
  await assertFails(setDoc(doc(db, "sessions", today), { ...s, score: 8 }));
  await assertFails(deleteDoc(doc(db, "sessions", today)));
});

test("bad shapes are rejected", async () => {
  const db = student();
  await assertFails(setDoc(doc(db, "sessions", today), { ...fresh(), extra: 1 }));
  await assertFails(setDoc(doc(db, "sessions", today), fresh({ date: "2020-01-01" })));
  await assertFails(setDoc(doc(db, "sessions", today), fresh({ contentDay: 0 })));
  await assertFails(setDoc(doc(db, "sessions", today), fresh({ open: "x".repeat(20001) })));
  await assertFails(setDoc(doc(db, "sessions", "2020-01-01"), fresh({ date: "2020-01-01" })), "can't backfill an old day");
  await assertFails(setDoc(doc(db, "other", "x"), { a: 1 }));
  await assertSucceeds(setDoc(doc(db, "sessions", today), fresh()));
  const startedAt = (await getDoc(doc(db, "sessions", today))).data().startedAt;
  await assertFails(setDoc(doc(db, "sessions", today), fresh({ startedAt, contentDay: 2 })), "contentDay can't change");
});
