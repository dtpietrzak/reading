// Pure helpers (no DOM, no Firebase) so they can be unit tested with node --test.

export const TZ = "America/Chicago";
export const MC_PER_STORY = 4;
export const OPEN_MIN_WORDS = 10;

export const TYPE_LABELS = {
  main_idea: "Main idea", detail: "Detail", inference: "Inference",
  vocabulary_in_context: "Vocabulary", author_purpose: "Author's purpose",
  sequence: "Sequence", cause_effect: "Cause & effect", character: "Character", theme: "Theme",
};

/** Today's date (YYYY-MM-DD) in Chicago, where the family lives. */
export function chicagoDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const pad3 = (n) => String(n).padStart(3, "0");
export const contentPath = (day) => `content/day-${pad3(day)}.json`;
export const isDone = (s) => !!(s && s.finishedAt);
export const wordCount = (t) => String(t || "").trim().split(/\s+/).filter(Boolean).length;

/**
 * Which content day today's session uses. Days are handed out in order by how many sessions are
 * finished, so a missed day never skips stories. Once the bank runs out it starts over at day 1.
 */
export function contentDayFor(sessions, today, bankDays) {
  const mine = sessions.find((s) => s.date === today);
  if (mine) return mine.contentDay;
  const finished = sessions.filter((s) => isDone(s) && s.date !== today).length;
  return (finished % Math.max(1, bankDays)) + 1;
}

/** A fresh session document for today. */
export function newSession(date, contentDay, nowMs) {
  return { date, contentDay, startedAt: nowMs, updatedAt: nowMs, finishedAt: null, answers: {}, open: "", activeMs: 0, step: 0, score: null, total: null };
}

export const mcQuestions = (content) => content.stories.flatMap((s) => s.questions.filter((q) => q.type !== "open"));
export const openQuestion = (content) => content.stories.flatMap((s) => s.questions).find((q) => q.type === "open");

/** True when every multiple-choice question of story `i` has an answer. */
export function storyAnswered(content, answers, i) {
  return content.stories[i].questions.filter((q) => q.type !== "open").every((q) => Number.isInteger(answers?.[q.id]));
}

/** Score the multiple-choice part of a session. */
export function scoreSession(session, content) {
  const items = mcQuestions(content).map((q) => {
    const chosen = Number.isInteger(session.answers?.[q.id]) ? session.answers[q.id] : null;
    return { id: q.id, type: q.type, q: q.q, choices: q.choices, chosen, correct: q.answer, ok: chosen === q.answer, explanation: q.explanation };
  });
  return { score: items.filter((i) => i.ok).length, total: items.length, items };
}

/** Accuracy by question type across finished sessions. contents: Map(contentDay -> content). */
export function typeStats(sessions, contents) {
  const out = {};
  for (const s of sessions) {
    if (!isDone(s)) continue;
    const c = contents.get(s.contentDay);
    if (!c) continue;
    for (const it of scoreSession(s, c).items) {
      const t = (out[it.type] ||= { right: 0, total: 0 });
      t.total++;
      if (it.ok) t.right++;
    }
  }
  return out;
}

const dayMs = 86400000;
const toUTC = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const addDays = (d, n) => new Date(toUTC(d) + n * dayMs).toISOString().slice(0, 10);

/** Consecutive days with a finished session, ending today (or yesterday if today isn't done yet). */
export function streak(sessions, today) {
  const done = new Set(sessions.filter(isDone).map((s) => s.date));
  let d = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/** Finished sessions oldest -> newest as { date, pct }. */
export function trend(sessions) {
  return sessions.filter((s) => isDone(s) && s.total)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({ date: s.date, pct: Math.round((s.score / s.total) * 100) }));
}

export function formatDuration(ms) {
  const m = Math.round((ms || 0) / 60000);
  if (m < 1) return "under 1 min";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function prettyDate(d) {
  return new Date(toUTC(d) + 12 * 3600000).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** Simple SVG sparkline path for 0-100 values. */
export function sparkPath(values, w = 300, h = 60, padY = 4) {
  if (!values.length) return "";
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  return values.map((v, i) => `${i ? "L" : "M"}${(values.length > 1 ? i * step : w / 2).toFixed(1)},${(padY + (1 - v / 100) * (h - 2 * padY)).toFixed(1)}`).join(" ");
}

/**
 * The content day the student will do next, for the parent preview:
 * today's session if it's in progress today; otherwise the next unfinished day in order
 * (when today's session is already finished, that's the next session).
 */
export function upcomingContentDay(sessions, today, bankDays) {
  const mine = sessions.find((s) => s.date === today);
  if (mine && !isDone(mine)) return mine.contentDay;
  const finished = sessions.filter(isDone).length;
  return (finished % Math.max(1, bankDays)) + 1;
}
