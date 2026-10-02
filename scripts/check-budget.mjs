// docs/SPEC.md §11: initial JS under 300 kB gzipped. Runs after `npm run build` (postbuild) and
// fails the build when the scripts index.html loads up front (entry and modulepreloads) exceed it.
// MediaPipe, the editor, recharts and react-pdf load later, as lazy chunks.

import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const BUDGET_KB = 300
const dist = new URL('../dist/', import.meta.url)
const html = readFileSync(new URL('index.html', dist), 'utf8')
const files = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].flatMap((match) =>
  match[1] ? [match[1]] : [],
)
if (files.length === 0) throw new Error('No scripts found in dist/index.html')

const total = files.reduce(
  (sum, file) => sum + gzipSync(readFileSync(new URL(file, dist))).length,
  0,
)
const kb = total / 1024
console.log(
  `Initial JS: ${kb.toFixed(1)} kB gzipped in ${files.length} files (budget ${BUDGET_KB} kB).`,
)
if (kb > BUDGET_KB) {
  console.error('Over budget: move the new code into a lazy route or a dynamic import().')
  process.exit(1)
}
