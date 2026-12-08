import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../public/js/logic.js";

const day1 = JSON.parse(readFileSync(new URL("../public/content/day-001.json", import.meta.url), "utf8"));
const done = (date, contentDay, extra = {}) => ({ date, contentDay, finishedAt: 1, answers: {}, open: "x", activeMs: 0, step: 3, score: 6, total: 8, ...extra });

test("chicagoDate uses America/Chicago", () => {
  assert.equal(L.chicagoDate(new Date("2026-12-08T05:30:00Z")), "2026-12-07"); // 11:30 pm CST
  assert.equal(L.chicagoDate(new Date("2026-12-08T06:30:00Z")), "2026-12-08");
  assert.equal(L.chicagoDate(new Date("2026-07-01T04:59:00Z")), "2026-06-30"); // CDT
});

test("content days go in order of finished sessions, so missed days don't skip stories", () => {
  assert.equal(L.contentDayFor([], "2026-12-07", 30), 1);
  const s = [done("2026-12-01", 1), done("2026-12-02", 2)];
  assert.equal(L.contentDayFor(s, "2026-12-07", 30), 3, "five missed days still get day 3");
  const unfinished = [...s, { date: "2026-12-05", contentDay: 3, finishedAt: null }];
  assert.equal(L.contentDayFor(unfinished, "2026-12-07", 30), 3, "an abandoned day doesn't use up content");
  assert.equal(L.contentDayFor([...s, { date: "2026-12-07", contentDay: 3, finishedAt: null }], "2026-12-07", 30), 3, "today's session keeps its day");
  assert.equal(L.contentDayFor([...s, done("2026-12-07", 3)], "2026-12-07", 30), 3, "finished today still shows today's");
  const many = Array.from({ length: 30 }, (_, i) => done(L.addDays("2026-01-01", i), i + 1));
  assert.equal(L.contentDayFor(many, "2026-12-07", 30), 1, "wraps after the bank is used");
});

test("scoring and story completion", () => {
  const mc = L.mcQuestions(day1);
  assert.equal(mc.length, 8);
  assert.equal(L.openQuestion(day1).type, "open");
  const answers = {};
  mc.forEach((q, i) => (answers[q.id] = i < 6 ? q.answer : (q.answer + 1) % 4));
  const r = L.scoreSession({ answers }, day1);
  assert.equal(r.score, 6); assert.equal(r.total, 8);
  assert.equal(r.items.filter((i) => !i.ok).length, 2);
  assert.equal(L.storyAnswered(day1, answers, 0), true);
  assert.equal(L.storyAnswered(day1, { [mc[0].id]: 0 }, 0), false);
  assert.equal(L.scoreSession({ answers: {} }, day1).score, 0);
});

test("type stats only count finished sessions", () => {
  const mc = L.mcQuestions(day1);
  const answers = Object.fromEntries(mc.map((q) => [q.id, q.answer]));
  const contents = new Map([[1, day1]]);
  const st = L.typeStats([done("2026-12-01", 1, { answers }), { date: "2026-12-02", contentDay: 1, finishedAt: null, answers: {} }], contents);
  const totals = Object.values(st).reduce((a, v) => a + v.total, 0);
  assert.equal(totals, 8);
  assert.ok(Object.values(st).every((v) => v.right === v.total));
});

test("streak counts back from today, or yesterday if today isn't done", () => {
  const s = [done("2026-12-05", 1), done("2026-12-06", 2), done("2026-12-03", 3)];
  assert.equal(L.streak(s, "2026-12-07"), 2);
  assert.equal(L.streak([...s, done("2026-12-07", 4)], "2026-12-07"), 3);
  assert.equal(L.streak(s, "2026-12-09"), 0);
});

test("trend, durations, words, sparkline", () => {
  assert.deepEqual(L.trend([done("2026-12-02", 2, { score: 8 }), done("2026-12-01", 1, { score: 4 }), { date: "2026-12-03", finishedAt: null }]),
    [{ date: "2026-12-01", pct: 50 }, { date: "2026-12-02", pct: 100 }]);
  assert.equal(L.formatDuration(0), "under 1 min");
  assert.equal(L.formatDuration(14 * 60000), "14 min");
  assert.equal(L.formatDuration(75 * 60000), "1 h 15 min");
  assert.equal(L.wordCount("  one two\nthree "), 3);
  assert.equal(L.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(L.prettyDate("2026-12-07"), "Mon, Dec 7");
  assert.match(L.sparkPath([0, 100]), /^M0\.0,56\.0 L300\.0,4\.0$/);
  const n = L.newSession("2026-12-07", 3, 5);
  assert.deepEqual(Object.keys(n).sort(), ["activeMs", "answers", "contentDay", "date", "finishedAt", "open", "score", "startedAt", "step", "total", "updatedAt"]);
});

test("upcomingContentDay: today's session if started, else the next one in order", () => {
  assert.equal(L.upcomingContentDay([], "2026-12-07", 30), 1);
  const s = [done("2026-12-01", 1), done("2026-12-02", 2)];
  assert.equal(L.upcomingContentDay(s, "2026-12-07", 30), 3, "today not started: next content");
  assert.equal(L.upcomingContentDay([...s, { date: "2026-12-07", contentDay: 3, finishedAt: null }], "2026-12-07", 30), 3, "today in progress");
  assert.equal(L.upcomingContentDay([...s, done("2026-12-07", 3)], "2026-12-07", 30), 4, "today done: next session");
  const many = Array.from({ length: 30 }, (_, i) => done(L.addDays("2026-01-01", i), i + 1));
  assert.equal(L.upcomingContentDay(many, "2026-12-07", 30), 1, "wraps after the bank is used");
});
