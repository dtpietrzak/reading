import { roleFor, STUDENT_EMAIL } from "./js/config.js";
import * as L from "./js/logic.js";
import { mockParams, createMockBackend } from "./js/mock.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LETTERS = ["A", "B", "C", "D"];
const main = $("#main");

const mock = mockParams();
let backend;
let user = null;
let bankDays = 0;
const contents = new Map();
let state = { sessions: [], session: null, content: null };
let today = mock?.today || L.chicagoDate();

// ---------- content ----------
async function loadBank() {
  if (bankDays) return bankDays;
  bankDays = (await (await fetch("content/index.json")).json()).days;
  return bankDays;
}
async function loadContent(day) {
  if (!contents.has(day)) contents.set(day, await (await fetch(L.contentPath(day))).json());
  return contents.get(day);
}

// ---------- shell ----------
function setHeader() {
  const acct = $("#account");
  if (user) {
    acct.hidden = false;
    acct.textContent = "Sign out";
    acct.title = user.email;
  } else acct.hidden = true;
}
$("#account").addEventListener("click", async () => {
  if (!confirm(`Sign out of ${user?.email}?`)) return;
  if (state.session && !L.isDone(state.session)) await flush();
  state = { sessions: [], session: null, content: null };
  backend.signOut();
});
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 4000);
}
const view = (html) => { main.innerHTML = html; };

// ---------- screens ----------
function signInScreen(err = "") {
  view(`<section class="center-card">
    <div class="logo" aria-hidden="true">📖</div>
    <h1>Daily Reading</h1>
    <p class="muted">Three short stories a day, with questions.</p>
    <button class="btn primary" id="signin">Sign in with Google</button>
    ${err ? `<p class="error">${esc(err)}</p>` : ""}
  </section>`);
  $("#signin").onclick = async () => {
    try { await backend.signIn(); } catch (e) { signInScreen(e.message); }
  };
}

function notAuthorizedScreen() {
  view(`<section class="center-card">
    <div class="logo" aria-hidden="true">🔒</div>
    <h1>Not set up for this account</h1>
    <p class="muted">You're signed in as <b>${esc(user.email)}</b>, which doesn't have access to this app.</p>
    <p class="muted">If this is the wrong account, sign out and try another one.</p>
    <button class="btn" id="out">Sign out</button>
  </section>`);
  $("#out").onclick = () => backend.signOut();
}

// ---------- student ----------
let tickTimer = null, lastTick = 0, saveTimer = null;
const localKey = (d) => `local:session:${d}`;

async function startStudent() {
  view(`<p class="muted center pad">Loading today's stories…</p>`);
  await loadBank();
  let sessions = [];
  try { sessions = await backend.listSessions(); } catch (e) { toast("Couldn't reach the server. Working offline."); }
  // A newer copy saved on this device (e.g. offline) wins.
  const local = JSON.parse(localStorage.getItem(localKey(today)) || "null");
  let session = sessions.find((s) => s.date === today);
  if (local && (!session || (local.updatedAt || 0) > (session.updatedAt || 0)) && !(session && L.isDone(session))) session = local;
  if (!session) {
    session = L.newSession(today, L.contentDayFor(sessions, today, bankDays), Date.now());
  }
  state = { sessions, session, content: await loadContent(session.contentDay) };
  if (!sessions.some((s) => s.date === today)) save(true);
  renderStudent();
  startTicking();
}

function startTicking() {
  clearInterval(tickTimer);
  lastTick = Date.now();
  tickTimer = setInterval(() => tick(true), 30000);
}
function tick(persist) {
  const now = Date.now();
  const s = state.session;
  if (s && !L.isDone(s) && !document.hidden) s.activeMs = (s.activeMs || 0) + Math.min(now - lastTick, 60000);
  lastTick = now;
  if (persist && s && !L.isDone(s)) save();
}
document.addEventListener("visibilitychange", () => {
  if (!state.session || L.isDone(state.session)) return;
  if (document.hidden) { tick(false); flush(); } else lastTick = Date.now();
});

function save(now = false) {
  const s = state.session;
  if (!s) return;
  s.updatedAt = Date.now();
  localStorage.setItem(localKey(s.date), JSON.stringify(s));
  clearTimeout(saveTimer);
  if (now) return push();
  saveTimer = setTimeout(push, 800);
}
function push() {
  const s = JSON.parse(JSON.stringify(state.session));
  return backend.saveSession(s).catch((e) => toast(e?.code === "permission-denied" ? "Saving was blocked. Ask a parent to check the app." : "Saved on this device. It will upload when you're online."));
}
async function flush() { clearTimeout(saveTimer); tick(false); state.session.updatedAt = Date.now(); localStorage.setItem(localKey(state.session.date), JSON.stringify(state.session)); push(); }

function progressDots(step) {
  return `<ol class="dots" aria-label="Progress">${[0, 1, 2].map((i) => `<li class="${i < step ? "done" : i === step ? "now" : ""}"><span class="sr">Story ${i + 1}</span></li>`).join("")}</ol>`;
}

function renderStudent() {
  const { session: s, content: c } = state;
  if (L.isDone(s) || s.step >= 3) return renderResults();
  const i = Math.max(0, Math.min(2, s.step || 0));
  const story = c.stories[i];
  const isOpen = story.questions.some((q) => q.type === "open");
  const qs = story.questions.map((q, qi) => {
    if (q.type === "open") {
      const n = L.wordCount(s.open);
      return `<div class="q open-q">
        <p class="q-text">${esc(q.q)}</p>
        <textarea id="open" rows="8" placeholder="Write your answer here…">${esc(s.open)}</textarea>
        <p class="hint" id="wc">${n} word${n === 1 ? "" : "s"}${n < L.OPEN_MIN_WORDS ? ` · write at least ${L.OPEN_MIN_WORDS}` : ""}</p>
      </div>`;
    }
    return `<fieldset class="q">
      <legend class="q-text"><span class="qn">${qi + 1}.</span> ${esc(q.q)}</legend>
      ${q.choices.map((ch, ci) => `<label class="choice"><input type="radio" name="${q.id}" value="${ci}" ${s.answers?.[q.id] === ci ? "checked" : ""}/><span class="letter">${LETTERS[ci]}</span><span>${esc(ch)}</span></label>`).join("")}
    </fieldset>`;
  }).join("");
  view(`<div class="reader">
    <div class="meta-row">${progressDots(i)}<span class="muted small">Story ${i + 1} of 3</span></div>
    <article class="story">
      <p class="genre">${esc(story.genre)}</p>
      <h1>${esc(story.title)}</h1>
      ${story.text.map((p) => `<p>${esc(p)}</p>`).join("")}
    </article>
    <section class="questions">
      <h2>${isOpen ? "Your turn to write" : "Questions"}</h2>
      ${isOpen ? "" : `<p class="muted small">Scroll up to reread any time.</p>`}
      ${qs}
      <div class="actions">
        ${i > 0 ? `<button class="btn ghost" id="back">← Back</button>` : "<span></span>"}
        <button class="btn primary" id="next">${isOpen ? "Finish" : "Next story →"}</button>
      </div>
      <p class="hint center" id="need"></p>
    </section>
  </div>`);
  scrollTo(0, 0);

  const need = $("#need");
  const ready = () => isOpen ? L.wordCount(s.open) >= L.OPEN_MIN_WORDS : L.storyAnswered(c, s.answers, i);
  const update = () => {
    $("#next").disabled = !ready();
    need.textContent = ready() ? "" : isOpen ? `Write at least ${L.OPEN_MIN_WORDS} words to finish.` : "Answer all 4 questions to continue.";
  };
  main.querySelectorAll("input[type=radio]").forEach((r) => r.addEventListener("change", () => {
    s.answers = { ...(s.answers || {}), [r.name]: Number(r.value) };
    save(); update();
  }));
  const ta = $("#open");
  if (ta) ta.addEventListener("input", () => {
    s.open = ta.value.slice(0, 5000);
    const n = L.wordCount(s.open);
    $("#wc").textContent = `${n} word${n === 1 ? "" : "s"}${n < L.OPEN_MIN_WORDS ? ` · write at least ${L.OPEN_MIN_WORDS}` : ""}`;
    save(); update();
  });
  const back = $("#back");
  if (back) back.onclick = () => { s.step = i - 1; save(); renderStudent(); };
  $("#next").onclick = () => {
    if (!ready()) return;
    if (isOpen) return finish();
    s.step = i + 1; save(); renderStudent();
  };
  update();
}

function finish() {
  const s = state.session;
  tick(false);
  const r = L.scoreSession(s, state.content);
  Object.assign(s, { step: 3, finishedAt: Date.now(), score: r.score, total: r.total });
  save(true);
  clearInterval(tickTimer);
  renderResults(true);
}

function renderResults(justFinished = false) {
  const { session: s, content: c } = state;
  const r = L.scoreSession(s, c);
  const wrong = r.items.filter((it) => !it.ok);
  const pct = r.total ? r.score / r.total : 0;
  const cheer = pct === 1 ? "Perfect score!" : pct >= 0.75 ? "Great work!" : pct >= 0.5 ? "Nice effort!" : "Good try. Every day helps.";
  const storyOf = (id) => c.stories.find((st) => id.startsWith(st.id));
  view(`<div class="reader results">
    <section class="score-card">
      <p class="muted small">${esc(L.prettyDate(s.date))}${justFinished ? "" : " · done for today"}</p>
      <div class="big-score">${r.score}<span>/${r.total}</span></div>
      <p class="cheer">${cheer}</p>
    </section>
    ${wrong.length ? `<h2>Let's look at the ones you missed</h2>
      ${wrong.map((it) => `<div class="review">
        <p class="from muted small">${esc(storyOf(it.id)?.title)}</p>
        <p class="q-text">${esc(it.q)}</p>
        <p class="yours">Your answer: <b>${it.chosen == null ? "—" : `${LETTERS[it.chosen]}. ${esc(it.choices[it.chosen])}`}</b></p>
        <p class="right">Correct answer: <b>${LETTERS[it.correct]}. ${esc(it.choices[it.correct])}</b></p>
        <p class="why">${esc(it.explanation)}</p>
      </div>`).join("")}` : `<p class="center">You got every multiple-choice question right.</p>`}
    <section class="saved-open">
      <h2>Your written answer</h2>
      <p class="muted small">Saved for your parents to read.</p>
      <blockquote>${esc(s.open).replace(/\n/g, "<br>")}</blockquote>
    </section>
    <section class="tomorrow">
      <p>✅ That's it for today. Come back tomorrow for three new stories.</p>
    </section>
  </div>`);
  scrollTo(0, 0);
}

// ---------- parent ----------
async function startParent() {
  view(`<p class="muted center pad">Loading report…</p>`);
  await loadBank();
  let sessions = [];
  try { sessions = await backend.listSessions(); } catch (e) { view(`<p class="error center pad">Couldn't load the report: ${esc(e.message)}</p>`); return; }
  sessions.sort((a, b) => b.date.localeCompare(a.date));
  await Promise.all([...new Set(sessions.map((s) => s.contentDay))].map((d) => loadContent(d).catch(() => null)));
  renderReport(sessions);
}

function renderReport(sessions) {
  const done = sessions.filter(L.isDone);
  const tr = L.trend(sessions);
  const right = done.reduce((a, s) => a + (s.score || 0), 0), total = done.reduce((a, s) => a + (s.total || 0), 0);
  const avgMs = done.length ? done.reduce((a, s) => a + (s.activeMs || 0), 0) / done.length : 0;
  const ts = Object.entries(L.typeStats(sessions, contents)).map(([t, v]) => ({ t, ...v, pct: Math.round((v.right / v.total) * 100) })).sort((a, b) => a.pct - b.pct || b.total - a.total);
  const last = tr.slice(-30);
  const spark = last.length ? `<svg class="spark" viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="Accuracy per session">
      <line x1="0" x2="300" y1="${4 + 0.25 * 56}" y2="${4 + 0.25 * 56}" class="grid"/><line x1="0" x2="300" y1="${4 + 0.5 * 56}" y2="${4 + 0.5 * 56}" class="grid"/>
      <path d="${L.sparkPath(last.map((p) => p.pct), 300, 64)}" class="line" vector-effect="non-scaling-stroke"/>
    </svg>
    <div class="spark-labels muted small"><span>${esc(L.prettyDate(last[0].date))}</span><span>last: ${last.at(-1).pct}%</span></div>` : `<p class="muted">No finished sessions yet.</p>`;
  const used = Math.min(done.length, bankDays);

  parentSessions = sessions;
  view(`<div class="report">
    <h1>Reading report</h1>
    <p class="muted small">Student: ${esc(STUDENT_EMAIL)}</p>
    <div class="stats">
      <div class="stat"><b>${done.length}</b><span>days done</span></div>
      <div class="stat"><b>${L.streak(sessions, today)}</b><span>day streak</span></div>
      <div class="stat"><b>${total ? Math.round((right / total) * 100) + "%" : "—"}</b><span>accuracy</span></div>
      <div class="stat"><b>${done.length ? L.formatDuration(avgMs) : "—"}</b><span>avg time</span></div>
    </div>
    <button class="btn primary preview-btn" id="preview">${esc(previewLabel(sessions))} →</button>
    <section class="card"><h2>Accuracy by session</h2>${spark}</section>
    <section class="card"><h2>By question type</h2>
      ${ts.length ? ts.map((x) => `<div class="type-row"><span class="tl">${esc(L.TYPE_LABELS[x.t] || x.t)}</span><span class="bar"><i style="width:${x.pct}%"></i></span><span class="tv">${x.right}/${x.total}</span></div>`).join("") : `<p class="muted">Nothing yet.</p>`}
    </section>
    <h2 class="list-h">Sessions</h2>
    ${sessions.length ? sessions.map(sessionCard).join("") : `<p class="muted">No sessions yet.</p>`}
    <p class="muted small center">Story bank: ${used} of ${bankDays} days used${done.length >= bankDays ? " (starting over; add more stories)" : ""}.</p>
  </div>`);
  $("#preview").onclick = async () => {
    const day = L.upcomingContentDay(sessions, today, bankDays);
    const c = await loadContent(day).catch(() => null);
    if (!c) return toast("Couldn't load the stories.");
    renderPreview(c, previewLabel(sessions));
  };
}

let parentSessions = [];

/** "Today's stories" while today is still open; "Next session" once today's session is finished. */
function previewLabel(sessions) {
  const mine = sessions.find((s) => s.date === today);
  return mine && L.isDone(mine) ? "Read next session's stories" : "Read today's stories";
}

/** Full story text, collapsible, in the same typography as the student view. */
function readStory(st) {
  return `<details class="read-story">
    <summary>Read story</summary>
    <article class="story">
      <p class="genre">${esc(st.genre)}</p>
      <h2 class="story-title">${esc(st.title)}</h2>
      ${st.text.map((p) => `<p>${esc(p)}</p>`).join("")}
    </article>
  </details>`;
}

function renderPreview(c, label) {
  view(`<div class="reader preview">
    <button class="link-btn back-link" id="back-report">← Back to report</button>
    <p class="muted small">${label.includes("next") ? "Next session" : "Today's stories"} · Story set ${c.day} · preview only, nothing is saved</p>
    ${c.stories.map((st, i) => {
      const isOpen = st.questions.some((q) => q.type === "open");
      return `<article class="story">
        <p class="genre">Story ${i + 1} · ${esc(st.genre)}</p>
        <h1>${esc(st.title)}</h1>
        ${st.text.map((p) => `<p>${esc(p)}</p>`).join("")}
      </article>
      <section class="questions">
        <h2>${isOpen ? "Open-ended question" : "Questions"}</h2>
        ${st.questions.map((q, qi) => q.type === "open"
          ? `<div class="q"><p class="q-text">${esc(q.q)}</p><p class="guide"><b>A strong answer:</b> ${esc(q.guide)}</p></div>`
          : `<div class="q">
            <p class="q-text"><span class="qn">${qi + 1}.</span> ${esc(q.q)} <span class="tag">${esc(L.TYPE_LABELS[q.type] || q.type)}</span></p>
            <ol class="ans-list">
              ${q.choices.map((ch, ci) => `<li class="ans ${ci === q.answer ? "correct" : ""}"><span class="letter">${LETTERS[ci]}</span><span>${esc(ch)}</span>${ci === q.answer ? `<span class="check" aria-label="correct">✓</span>` : ""}</li>`).join("")}
            </ol>
            <p class="why">${esc(q.explanation)}</p>
          </div>`).join("")}
      </section>`;
    }).join("")}
    <button class="btn" id="back-report-2">← Back to report</button>
  </div>`);
  const back = () => { renderReport(parentSessions); scrollTo(0, 0); };
  $("#back-report").onclick = back;
  $("#back-report-2").onclick = back;
  scrollTo(0, 0);
}

function sessionCard(s) {
  const c = contents.get(s.contentDay);
  if (!c) return `<div class="card session"><b>${esc(L.prettyDate(s.date))}</b> <span class="muted">(content day ${s.contentDay} missing)</span></div>`;
  const r = L.scoreSession(s, c);
  const finished = L.isDone(s);
  const oq = L.openQuestion(c);
  const answeredMc = r.items.filter((it) => it.chosen != null).length;
  return `<div class="card session">
    <div class="session-top">
      <div><b>${esc(L.prettyDate(s.date))}</b> <span class="muted small">· Day ${s.contentDay}</span></div>
      <div class="pill ${finished ? (r.score / r.total >= 0.75 ? "good" : r.score / r.total >= 0.5 ? "ok" : "low") : "wip"}">${finished ? `${r.score}/${r.total}` : "In progress"}</div>
    </div>
    <p class="muted small">${c.stories.map((st) => esc(st.title)).join(" · ")}</p>
    <p class="muted small">${L.formatDuration(s.activeMs)}${finished ? "" : ` · ${answeredMc}/${r.total} answered`}</p>
    <div class="open-answer">
      <p class="small"><b>Written answer</b>: <span class="muted">${esc(oq?.q)}</span></p>
      ${s.open ? `<blockquote>${esc(s.open).replace(/\n/g, "<br>")}</blockquote>` : `<p class="muted small">Not written yet.</p>`}
    </div>
    <details>
      <summary>Show every question</summary>
      ${c.stories.map((st) => `<div class="det-story"><h3>${esc(st.title)} <span class="muted small">· ${esc(st.genre)}</span></h3>
        ${readStory(st)}
        ${st.questions.map((q) => {
          if (q.type === "open") return `<div class="det-q"><p class="small"><b>Open question.</b> ${esc(q.q)}</p><p class="small muted"><b>A strong answer:</b> ${esc(q.guide)}</p></div>`;
          const ch = s.answers?.[q.id];
          const ok = ch === q.answer;
          return `<div class="det-q ${ch == null ? "" : ok ? "ok" : "bad"}">
            <p class="small"><span class="mark">${ch == null ? "·" : ok ? "✓" : "✗"}</span> ${esc(q.q)} <span class="tag">${esc(L.TYPE_LABELS[q.type] || q.type)}</span></p>
            <p class="small">His answer: ${ch == null ? "—" : `${LETTERS[ch]}. ${esc(q.choices[ch])}`}</p>
            ${ok ? "" : `<p class="small">Correct: ${LETTERS[q.answer]}. ${esc(q.choices[q.answer])}</p>`}
          </div>`;
        }).join("")}</div>`).join("")}
    </details>
  </div>`;
}

// ---------- boot ----------
function onAuth(u) {
  user = u;
  setHeader();
  clearInterval(tickTimer);
  if (!u) return signInScreen();
  const role = roleFor(u.email, u.verified);
  if (role === "student") return startStudent().catch((e) => view(`<p class="error center pad">${esc(e.message)}</p>`));
  if (role === "parent") return startParent().catch((e) => view(`<p class="error center pad">${esc(e.message)}</p>`));
  notAuthorizedScreen();
}

async function boot() {
  if (mock) {
    const { sampleSessions } = await import("./js/sample.js");
    backend = createMockBackend(mock, mock.seed ? await sampleSessions(today) : []);
  } else {
    const { createFirebaseBackend } = await import("./js/cloud.js");
    backend = createFirebaseBackend();
  }
  try {
    await backend.init(onAuth, (msg) => msg && toast(msg));
  } catch (e) {
    view(`<section class="center-card"><h1>Can't connect</h1><p class="muted">Check your internet connection and reload.</p><button class="btn" onclick="location.reload()">Reload</button></section>`);
  }
}
boot();

if ("serviceWorker" in navigator && !mock && location.hostname !== "localhost") navigator.serviceWorker.register("sw.js");
