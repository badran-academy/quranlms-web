#!/usr/bin/env node
// Rename the entry chunk (assets/index-<v>.js) on every deploy and rewrite every reference to it.
//
// Why: the in-app update check compares the entry chunk's version (taken from its filename) with the one
// index.html points at. If the entry keeps its old name while its content changes, a device holding the
// previous build never sees a newer version. A new name per deploy makes the signal change every time.
//
// Usage (repo root, after the chunk rename):
//   node tools/rename-entry.mjs --dist . --version 184 [--dry]

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dist = path.resolve(get('--dist', '.'));
const version = get('--version');
const dry = args.includes('--dry');
if (!version) { console.error('need --version <n>'); process.exit(1); }

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const m = html.match(/assets\/(index-[A-Za-z0-9_-]+\.js)/);
if (!m) { console.error('no entry chunk referenced by index.html'); process.exit(1); }
const from = m[1];
const to = `index-v${version}.js`;
if (from === to) { console.log(JSON.stringify({ renamed: null, note: 'entry already at this version' })); process.exit(0); }
const src = path.join(dist, 'assets', from);
if (!fs.existsSync(src)) { console.error('entry file missing: ' + from); process.exit(1); }

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name === '.git' || e.name === 'node_modules') continue; walk(p, out); }
    else if (/\.(js|html|json|css|webmanifest|txt)$/.test(e.name)) out.push(p);
  }
  return out;
};

const files = walk(dist);
let rewritten = 0;
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  if (!t.includes(from)) continue;
  const next = t.split(from).join(to);
  if (!dry) fs.writeFileSync(f, next);
  rewritten++;
}
if (!dry) fs.renameSync(src, path.join(dist, 'assets', to));
console.log(JSON.stringify({ renamed: `${from} -> ${to}`, filesRewritten: rewritten, dry }));
