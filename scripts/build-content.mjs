#!/usr/bin/env node
// content-src/day-NNN.md -> public/content/day-NNN.json (+ index.json). Run: npm run content
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseDay, stripPrivate } from "./content-lib.mjs";
const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "content-src"), OUT = join(ROOT, "public", "content");
mkdirSync(OUT, { recursive: true });
const files = readdirSync(SRC).filter((f) => /^day-\d{3}\.md$/.test(f)).sort();
files.forEach((f, i) => {
  const day = Number(f.slice(4, 7));
  if (day !== i + 1) throw new Error(`content-src days must be numbered 1..N with no gaps (found ${f} at position ${i + 1})`);
  const json = stripPrivate(parseDay(readFileSync(join(SRC, f), "utf8"), day));
  writeFileSync(join(OUT, f.replace(".md", ".json")), JSON.stringify(json, null, 1) + "\n");
});
writeFileSync(join(OUT, "index.json"), JSON.stringify({ days: files.length }) + "\n");
console.log(`Built ${files.length} days into public/content/`);
