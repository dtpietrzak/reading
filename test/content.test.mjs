// Validates the whole story bank: shape, answers, tags, word counts, and that the built JSON
// matches content-src (run `npm run content` after editing a story).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { parseDay, stripPrivate, MC_TYPES, wordCount } from "../scripts/content-lib.mjs";

const SRC = new URL("../content-src/", import.meta.url);
const OUT = new URL("../public/content/", import.meta.url);
const srcFiles = readdirSync(SRC).filter((f) => /^day-\d{3}\.md$/.test(f)).sort();
const days = srcFiles.map((f) => ({ f, parsed: parseDay(readFileSync(new URL(f, SRC), "utf8"), Number(f.slice(4, 7))) }));

test("bank has at least 30 days, numbered 1..N with no gaps", () => {
  assert.ok(days.length >= 30, `only ${days.length} days`);
  days.forEach((d, i) => assert.equal(d.parsed.day, i + 1, d.f));
  assert.deepEqual(JSON.parse(readFileSync(new URL("index.json", OUT), "utf8")), { days: days.length });
});

test("public/content is up to date with content-src", () => {
  for (const { f, parsed } of days) {
    const built = JSON.parse(readFileSync(new URL(f.replace(".md", ".json"), OUT), "utf8"));
    assert.deepEqual(built, stripPrivate(parsed), `${f} is stale: run npm run content`);
  }
});

for (const { f, parsed } of days) {
  test(`${f}: 3 stories, 4/4/1 questions, valid choices and tags`, () => {
    assert.equal(parsed.stories.length, 3);
    const titles = new Set();
    parsed.stories.forEach((s, si) => {
      assert.ok(s.title && s.genre, `${s.id} needs title and genre`);
      assert.ok(!titles.has(s.title)); titles.add(s.title);
      assert.ok(s.text.length >= 4, `${s.id} should have paragraphs`);
      const words = wordCount(s.text);
      assert.ok(words >= 350 && words <= 600, `${s.id} has ${words} words (want 350-600)`);
      if (si < 2) {
        assert.equal(s.questions.length, 4, `${s.id} needs 4 questions`);
        const positions = new Set();
        for (const q of s.questions) {
          assert.ok(MC_TYPES.includes(q.type), `${q.id} has unknown type ${q.type}`);
          assert.ok(q.q.length > 10, `${q.id} prompt`);
          assert.equal(q.choices.length, 4, `${q.id} needs 4 choices`);
          assert.equal(new Set(q.choices.map((c) => c.toLowerCase())).size, 4, `${q.id} has duplicate choices`);
          q.choices.forEach((c) => assert.ok(c.length > 0, `${q.id} empty choice`));
          assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `${q.id} answer index`);
          assert.equal(q._correctCount, 1, `${q.id} must have exactly one correct choice`);
          assert.ok(q.explanation && q.explanation.length > 15, `${q.id} needs an explanation`);
          positions.add(q.answer);
        }
        assert.equal(positions.size, 4, `${s.id}: answers should use A-D once each`);
      } else {
        assert.equal(s.questions.length, 1, `${s.id} needs exactly 1 question`);
        const [q] = s.questions;
        assert.equal(q.type, "open");
        assert.ok(q.q.length > 20 && q.guide.length > 40, `${q.id} needs a prompt and a parent guide`);
        assert.equal(q.choices, undefined);
      }
    });
  });
}

test("correct answers are spread evenly over A-D across the bank", () => {
  const pos = [0, 0, 0, 0];
  for (const { parsed } of days) for (const s of parsed.stories) for (const q of s.questions) if (q.type !== "open") pos[q.answer]++;
  const total = pos.reduce((a, b) => a + b, 0);
  pos.forEach((n) => assert.ok(Math.abs(n / total - 0.25) < 0.03, `answer positions ${pos}`));
});

test("every question type is used", () => {
  const seen = new Set();
  for (const { parsed } of days) for (const s of parsed.stories) for (const q of s.questions) seen.add(q.type);
  for (const t of MC_TYPES) assert.ok(seen.has(t), `no ${t} questions`);
});

test("story ids are unique across the bank", () => {
  const ids = days.flatMap((d) => d.parsed.stories.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
});
