// Sample history for the localhost mock (?mock=parent&seed=1). Not used on the live site.
import { addDays, contentPath, scoreSession } from "./logic.js";

export async function sampleSessions(today) {
  const out = [];
  const opens = [
    "I think Ivo means they should record messages for their future selves on Kessa. The ship lost hope when Earth went quiet, and this gives everyone something to look forward to instead of just waiting.",
    "At first they think the house is old and annoying, like the duck wallpaper and creaky stairs. At the end they care about Elsa and want to learn her story, so the house feels special to them.",
    "Page fits because the robot loves books and reads pages while it cleans. Also a page was a helper for a knight and the robot is a helper who wants to matter in the story.",
    "It is hard because the land was his dad's and he loved farming it, but the dust ruined everything and Sam is getting sick. Staying is dangerous but leaving means giving up their home.",
    "The notebook saved Lola Fe's stories about her village and the typhoon and meeting grandpa. That matters because those memories would be lost otherwise.",
  ];
  const picks = [[1, 1, 1, 0, 1, 1, 0, 1], [1, 1, 0, 1, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 0, 1, 1, 1], [1, 1, 1, 1, 1, 1, 0, 1]];
  for (let i = 0; i < 5; i++) {
    const date = addDays(today, -(5 - i) - (i < 2 ? 1 : 0));
    const c = await (await fetch(contentPath(i + 1))).json();
    const answers = {};
    let k = 0;
    for (const st of c.stories) for (const q of st.questions) if (q.type !== "open") answers[q.id] = picks[i][k++] ? q.answer : (q.answer + 1) % 4;
    const s = { date, contentDay: i + 1, startedAt: 0, updatedAt: 0, finishedAt: 1, answers, open: opens[i], activeMs: (14 + i * 3) * 60000, step: 3, score: null, total: null };
    const r = scoreSession(s, c);
    out.push({ ...s, score: r.score, total: r.total });
  }
  return out;
}
