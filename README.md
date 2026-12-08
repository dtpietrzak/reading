# Daily Reading

Live at **https://reading.davidp.dev**

A daily reading-comprehension trainer for an 8th grader. Each day has one session of three short stories:

- **Stories 1 and 2:** four multiple-choice questions each (four choices, one right answer).
- **Story 3:** one open-ended question, answered in writing.

After finishing, the student sees the score, what he missed (his answer, the right answer and a short explanation), and "come back tomorrow". Parents get a report: every session by date with score, time spent and the written answer in full, the accuracy trend, accuracy by question type, and streak and days completed.

It's an installable PWA with no build step and the same setup as `diet` and `pt`. It's a static site on an assets-only Cloudflare Worker, with Google sign-in and Firestore on the Firebase free (Spark) plan.

## Who can use it

Access is hard-coded in **two places that must match**, and `npm test` fails if they don't:

| File | Line |
| --- | --- |
| `firestore.rules` (server, the real gate) | `function studentEmail() { return '…'; }` and `function parentEmails() { return [ … ]; }` |
| `public/js/config.js` (client routing) | `export const STUDENT_EMAIL = "…";` and `export const PARENT_EMAILS = [ … ];` |

- **Student:** reads stories and writes only his own day's session. A finished session is locked.
- **Parents:** read everything and can't write anything.
- **Anyone else**, any unverified email or any non-Google sign-in, can't read or write anything and sees a "Not set up for this account" screen.

### Right now (testing)

Sydney is the temporary student, so both sides can be tried:

```
firestore.rules       function studentEmail() { return 'sydneycathleen1@gmail.com'; }
                      function parentEmails() { return ['dtpietrzak@gmail.com']; }
public/js/config.js   export const STUDENT_EMAIL = "sydneycathleen1@gmail.com";
                      export const PARENT_EMAILS = ["dtpietrzak@gmail.com"];
```

### The swap, once the son has a Google account

1. Change the four lines (replace `SON@gmail.com` with his address):

   ```
   firestore.rules       function studentEmail() { return 'SON@gmail.com'; }
                         function parentEmails() { return ['dtpietrzak@gmail.com', 'sydneycathleen1@gmail.com']; }
   public/js/config.js   export const STUDENT_EMAIL = "SON@gmail.com";
                         export const PARENT_EMAILS = ["dtpietrzak@gmail.com", "sydneycathleen1@gmail.com"];
   ```

2. Clear Sydney's test sessions, so he starts at day 1 and the report starts empty. This deletes all session data:

   ```bash
   npx --yes firebase-tools@latest firestore:delete sessions --recursive --project reading-davidp
   ```

3. Run `npm test && npm run deploy:rules && npm run deploy`.

## Parents reading the stories

On the report, each session's "Show every question" has a **Read story** toggle above each story's questions, showing the full text. A **Read today's stories** button near the top opens the stories and questions (correct answers marked, with explanations) for the story set the student gets next: today's if it's still open, otherwise the next one. It's read-only; parents never write session data. The stories are static files in `public/content`, so this needs no rules change.

## How sessions are assigned

- The day follows the **America/Chicago** date. Each day's session is stored in `sessions/{YYYY-MM-DD}`.
- Content goes **in order of finished sessions**. The Nth session he finishes uses `day-N`, so a missed day never skips stories. When the bank runs out it starts over at day 1, and the report notes it.
- Progress is saved as he goes, both on the device and in Firestore, so a refresh or app restart picks up where he left off. Time spent only counts while the page is visible.

Firestore document `sessions/{date}`:

```js
{ date, contentDay, startedAt, updatedAt, finishedAt /* null until done */,
  answers: { "d003-s1-q2": 1, ... },   // choice index per question id
  open: "his written answer", activeMs, step /* 0-2 story, 3 done */, score, total }
```

## Stories

The stories live in `content-src/day-NNN.md`, one file per day, all original. `npm run content` builds them into `public/content/day-NNN.json` plus `index.json`. The bank has 30 days (90 stories), with roughly 360–450 words per story, aimed at Lexile 1000–1150. Genres are realistic fiction, mystery, sci-fi, humor, history-based fiction and nonfiction narrative.

Source format:

```md
# Story
title: The Last Shift at Harbor Light
genre: realistic fiction

Paragraphs, separated by blank lines…

## Q main_idea            (or: detail, inference, vocabulary_in_context, author_purpose,
What is this story mostly about?     sequence, cause_effect, character, theme)
* the correct answer always goes first, marked with *
- wrong answer
- wrong answer
- wrong answer
> One-sentence explanation shown after he finishes.

## Q open                 (third story only: one open question)
The question…
> What a strong answer includes (shown to parents only).
```

The build moves the correct answer so that in each story the answers use A, B, C and D once each. The order is seeded, so a rebuild never reshuffles.

**To add more days:** add `content-src/day-031.md` and so on, run `npm run content`, then `npm test`. The test checks the 3-story and 4/4/1 question shape, four unique choices, exactly one correct answer, a valid type tag, explanations, 350–600 words, and that the built JSON is up to date. Then run `npm run deploy`.

## Layout

- `public/app.js`: UI (sign-in, student flow, results, parent report, not-authorized)
- `public/js/logic.js`: pure logic (Chicago date, content assignment, scoring, stats); tested
- `public/js/config.js`: Firebase web config, plus the student and parent emails
- `public/js/cloud.js`: Firebase Auth and Firestore
- `public/js/mock.js`, `sample.js`: local mock backend for development and screenshots (localhost only)
- `scripts/`: `build-content.mjs`, `gen-sw.mjs` (content-hashed SW cache), `sync-auth-helpers.sh`
- `test/`: `npm test` (content validator, logic, rules/config match). `test/rules.emu.mjs` holds the Firestore rules tests.

## Dev, test and deploy

```bash
npm i
npm run dev            # http://localhost:5184 (real Firebase; use localhost, not 127.0.0.1, for sign-in)
                       # or without Firebase: http://localhost:5184/?mock=student  (mock=parent&seed=1, mock=other, mock=out;
                       #   &today=YYYY-MM-DD to fake the date, &reset=1 to clear)
npm test
npm run test:rules     # Firestore emulator; needs Java 11+ on PATH
npm run deploy         # builds content, regenerates sw.js, then cf deploy ./public -> reading.davidp.dev
npm run deploy:rules
npm run deploy:all     # test, rules, site
```

## Firebase setup (one time, done 2026-12-07)

The project is `reading-davidp`, on the Spark free plan with no billing account. Firestore `(default)` is in `nam5`, and Google sign-in is enabled. Authorized domains are `reading.davidp.dev`, `localhost` and the Firebase defaults. The browser API key is restricted by HTTP referrer to reading.davidp.dev, localhost:5184 and the firebaseapp.com/web.app domains. Console: https://console.firebase.google.com/project/reading-davidp

```bash
npx --yes firebase-tools@latest projects:create reading-davidp --display-name Reading
npx --yes firebase-tools@latest apps:create WEB reading --project reading-davidp
npx --yes firebase-tools@latest apps:sdkconfig WEB --project reading-davidp   # -> public/js/config.js
npm run deploy:rules   # also enables the Firestore API and creates the nam5 database
npm run deploy:auth    # enables Google sign-in
npm run sync-auth-helpers && npm run deploy
```

The Firebase web `apiKey` in `config.js` is a public identifier, not a secret. Access is enforced by `firestore.rules`.

## License

MIT
