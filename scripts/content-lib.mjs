// Parses the hand-written story sources (content-src/day-NNN.md) into the JSON the app loads.
// Authors always write the correct choice first ("* "); the build moves it so that within every
// multiple-choice story each of the 4 positions (A-D) is the answer exactly once, in a seeded order.

export const MC_TYPES = [
  "main_idea", "detail", "inference", "vocabulary_in_context",
  "author_purpose", "sequence", "cause_effect", "character", "theme",
];
export const TYPE_LABELS = {
  main_idea: "Main idea", detail: "Detail", inference: "Inference",
  vocabulary_in_context: "Vocabulary", author_purpose: "Author's purpose",
  sequence: "Sequence", cause_effect: "Cause & effect", character: "Character", theme: "Theme",
};

export const wordCount = (paras) => paras.join(" ").split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;

// Small deterministic PRNG so rebuilding never reshuffles answers.
function seeded(str) {
  let h = 2166136261;
  for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1e9) / 1e9; };
}
function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function parseDay(src, day) {
  const blocks = src.replace(/\r/g, "").split(/^# Story[ \t]*$/m).slice(1);
  const stories = blocks.map((block, si) => {
    const [head, ...qblocks] = block.split(/^## Q[ \t]+/m);
    const lines = head.trim().split("\n");
    const meta = {};
    while (lines.length && /^(title|genre):/.test(lines[0])) {
      const [k, ...v] = lines.shift().split(":");
      meta[k.trim()] = v.join(":").trim();
    }
    const text = lines.join("\n").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
    const id = `d${String(day).padStart(3, "0")}-s${si + 1}`;
    const rnd = seeded(id);
    const positions = shuffle([0, 1, 2, 3], rnd);
    const questions = qblocks.map((qb, qi) => {
      const ql = qb.trim().split("\n").map((l) => l.trim()).filter(Boolean);
      const type = ql.shift();
      const prompt = [];
      while (ql.length && !/^[*\->]\s/.test(ql[0])) prompt.push(ql.shift());
      const correct = ql.filter((l) => l.startsWith("* ")).map((l) => l.slice(2).trim());
      const wrong = ql.filter((l) => l.startsWith("- ")).map((l) => l.slice(2).trim());
      const note = ql.filter((l) => l.startsWith("> ")).map((l) => l.slice(2).trim()).join(" ");
      const q = { id: `${id}-q${qi + 1}`, type, q: prompt.join(" ") };
      if (type === "open") return { ...q, guide: note };
      const answer = positions[qi % 4];
      const others = shuffle(wrong, rnd);
      const choices = others.slice();
      choices.splice(answer, 0, correct[0]);
      return { ...q, choices, answer, explanation: note, _correctCount: correct.length };
    });
    return { id, title: meta.title || "", genre: meta.genre || "", words: wordCount(text), text, questions };
  });
  return { day, stories };
}

export const stripPrivate = (d) => JSON.parse(JSON.stringify(d, (k, v) => (k.startsWith("_") ? undefined : v)));
