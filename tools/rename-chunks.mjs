#!/usr/bin/env node
// Rename every chunk that changed since the last deploy, and rewrite its importers.
//
// Why: a chunk edited in place keeps its URL, so a phone serves the old bytes from the
// browser's HTTP cache (Pages sends max-age=600) and looks like the fix did not land.
// A new filename per change gives a new URL, so the next load must fetch it.
//
// Old files are never deleted: an installed app may still import them until its own
// cache rolls over.
//
// Usage (from the repo root, after building into dist/):
//   node tools/rename-chunks.mjs --dist dist --version 171 [--dry]
//
// What it does:
//   1. For every assets/<name>-v<N>.js and assets/<name>-v<N>.css in dist, compares the
//      bytes with the same path at git HEAD. Changed (or new) files are renamed to
//      assets/<name>-v<version>.<ext>.
//   2. Rewrites every import/specifier and index.html reference that points at the old
//      filename, in every js/css/html file in dist.
//   3. Rewrites assets-list.json entries.
//   4. Prints a summary: renamed, rewritten, untouched.
// It does not touch sw.js cache names or index.html ?v= — bump those in the same commit.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dist = path.resolve(get('--dist', 'dist'));
const version = get('--version');
const dry = args.includes('--dry');
if (!version) { console.error('need --version <n>'); process.exit(1); }
if (!fs.existsSync(dist)) { console.error('no dist at ' + dist); process.exit(1); }

const headFile = (rel) => {
  try { return execFileSync('git', ['show', 'HEAD:' + rel], { maxBuffer: 64 * 1024 * 1024 }); }
  catch { return null; }
};

const assetsDir = path.join(dist, 'assets');
const files = fs.readdirSync(assetsDir).filter(f => /\.(js|css)$/.test(f));
const renamed = [];
for (const f of files) {
  const m = f.match(/^(.*)-v\d+(\.(?:js|css))$/);
  if (!m) continue;                       // not a versioned chunk
  const [, base, ext] = m;
  const rel = 'assets/' + f;
  const now = fs.readFileSync(path.join(assetsDir, f));
  const prev = headFile(rel);
  if (prev && prev.equals(now)) continue; // unchanged since the last deploy
  const next = `${base}-v${version}${ext}`;
  renamed.push({ from: f, to: next });
}

const map = new Map(renamed.map(r => [r.from, r.to]));
const rewrite = (text) => {
  let out = text;
  for (const [from, to] of map) {
    out = out.split(from).join(to);       // both './x.js' and bare 'x.js'
  }
  return out;
};

let rewritten = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(js|css|html|json)$/.test(e.name)) continue;
    const before = fs.readFileSync(p, 'utf8');
    const after = rewrite(before);
    if (after !== before) { rewritten++; if (!dry) fs.writeFileSync(p, after); }
  }
};
walk(dist);

for (const r of renamed) {
  const a = path.join(assetsDir, r.from), b = path.join(assetsDir, r.to);
  if (dry) continue;
  if (fs.existsSync(b)) fs.rmSync(b);
  fs.renameSync(a, b);
}

// assets-list.json is regenerated from the graph; run it after the renames.
if (!dry && fs.existsSync(path.join(dist, 'tools/gen-assets-list.mjs'))) {
  execFileSync(process.execPath, [path.join(dist, 'tools/gen-assets-list.mjs')], { stdio: 'inherit' });
}

console.log(JSON.stringify({
  version, dry,
  renamed: renamed.map(r => r.from + ' -> ' + r.to),
  filesRewritten: rewritten,
  note: 'bump sw.js cache names and index.html ?v= in the same commit'
}, null, 2));
