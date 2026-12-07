// Local-only stand-in for Firebase, used for screenshots and development on localhost:
//   http://localhost:5184/?mock=student   (or parent / other / out)
// Add &today=2026-12-08 to pretend it's another day, &seed=1 to load sample history, &reset=1 to clear.
// Data lives in localStorage under "mock:sessions". Never active on the live site.
import { STUDENT_EMAIL, PARENT_EMAILS } from "./config.js";

export function mockParams() {
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) return null;
  const p = new URLSearchParams(location.search);
  return p.get("mock") ? { who: p.get("mock"), today: p.get("today"), seed: p.get("seed") === "1", reset: p.get("reset") === "1" } : null;
}

const KEY = "mock:sessions";
const read = () => JSON.parse(localStorage.getItem(KEY) || "{}");
const write = (o) => localStorage.setItem(KEY, JSON.stringify(o));

export function createMockBackend({ who, seed, reset }, seedSessions = []) {
  if (reset) localStorage.removeItem(KEY);
  if (seed) { const o = read(); for (const s of seedSessions) o[s.date] = s; write(o); }
  const users = {
    student: { email: STUDENT_EMAIL, name: "Student", verified: true },
    parent: { email: PARENT_EMAILS[0], name: "Parent", verified: true },
    other: { email: "someone.else@gmail.com", name: "Someone Else", verified: true },
    out: null,
  };
  let cb;
  let user = who in users ? users[who] : null;
  return {
    async init(onAuth) { cb = onAuth; setTimeout(() => cb(user), 0); },
    async signIn() { user = users.student; cb(user); },
    async signOut() { user = null; cb(null); },
    async listSessions() { return Object.values(read()); },
    async saveSession(s) { const o = read(); o[s.date] = JSON.parse(JSON.stringify(s)); write(o); },
  };
}
