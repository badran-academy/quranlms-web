// Generate assets-list.json (the service worker precache list) from the real build output.
// Walks the module graph from the entry script in index.html, following static and dynamic imports,
// and adds any local file index.html itself references (icons, manifest, stylesheets).
// Run from the build directory: node tools/gen-assets-list.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve, relative, posix } from 'node:path'

const root = process.cwd()
const html = readFileSync(resolve(root, 'index.html'), 'utf8')
const out = new Set()

const entry = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/i)?.[1]
if (!entry) { console.error('no module entry in index.html'); process.exit(1) }

// local refs in the html itself
for (const m of html.matchAll(/(?:href|src)="((?!https?:|data:|\/\/)[^"]+)"/gi)) {
  const p = m[1].replace(/^\.\//, '').split('?')[0]
  if (p && existsSync(resolve(root, p))) out.add(p)
}

const queue = []
const seen = new Set()
const push = (p) => {
  const k = p.replace(/^\.\//, '').split('?')[0]
  if (!k || seen.has(k) || !existsSync(resolve(root, k))) return
  seen.add(k); out.add(k); queue.push(k)
}
push(entry.replace(/^\.\//, ''))

const SPEC = /(?:import|export)\s*(?:[^'"()]*?\bfrom\s*)?["'`](\.{1,2}\/[^"'`]+)["'`]|import\s*\(\s*["'`](\.{1,2}\/[^"'`]+)["'`]\s*\)|["'](\.{1,2}\/[^"']+\.(?:js|css))["']/g

while (queue.length) {
  const file = queue.shift()
  if (!/\.(js|mjs|css)$/.test(file)) continue
  const src = readFileSync(resolve(root, file), 'utf8')
  for (const m of src.matchAll(SPEC)) {
    const spec = m[1] || m[2] || m[3]
    if (!spec) continue
    const a = posix.normalize(posix.join(posix.dirname(file), spec))
    const b = spec.replace(/^\.\//, '')
    const cands = [a, b, a.replace(/^assets\/assets\//, 'assets/'), posix.normalize(posix.join('assets', spec))]
    const hit = cands.find((c) => existsSync(resolve(root, c)))
    if (hit) push(hit)
  }
}

const list = [...out].sort()
writeFileSync(resolve(root, 'assets-list.json'), JSON.stringify(list) + '\n')
console.log('assets-list.json:', list.length, 'files')
for (const f of list) if (!existsSync(resolve(root, f))) console.log('MISSING', f)
