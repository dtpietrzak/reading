// The student and parent lists live in two places (rules for the server, config.js for routing).
// This keeps them identical so the swap can't be half done.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STUDENT_EMAIL, PARENT_EMAILS, roleFor } from "../public/js/config.js";

const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");

test("firestore.rules and config.js list the same student and parents", () => {
  const student = rules.match(/function studentEmail\(\) \{ return '([^']+)'; \}/)?.[1];
  const parents = rules.match(/function parentEmails\(\) \{ return \[([^\]]*)\]; \}/)?.[1];
  assert.equal(student, STUDENT_EMAIL);
  assert.deepEqual([...parents.matchAll(/'([^']+)'/g)].map((m) => m[1]), PARENT_EMAILS);
  assert.ok(!PARENT_EMAILS.includes(STUDENT_EMAIL), "the student can't also be a parent");
});

test("roles", () => {
  assert.equal(roleFor(STUDENT_EMAIL), "student");
  assert.equal(roleFor(PARENT_EMAILS[0]), "parent");
  assert.equal(roleFor(PARENT_EMAILS[0].toUpperCase()), "parent");
  assert.equal(roleFor("someone@gmail.com"), "none");
  assert.equal(roleFor(STUDENT_EMAIL, false), "none", "unverified email gets nothing");
  assert.equal(roleFor(null), "none");
});

test("rules: require verified Google sign-in and deny everything else", () => {
  assert.match(rules, /email_verified == true/);
  assert.match(rules, /sign_in_provider == 'google.com'/);
  assert.match(rules, /allow delete: if false;/);
  assert.equal((rules.match(/match \/sessions\/\{date\}/g) || []).length, 1);
  assert.ok(!/allow (read|write)[^;]*: if true/.test(rules));
});
