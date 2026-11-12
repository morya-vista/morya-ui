import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createComponentStyleManifest, toComponentStyleImport } from './component-style-manifest.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'src')
const compsDir = join(src, 'components')
const manifest = createComponentStyleManifest(src)
const comps = manifest.map((entry) => entry.folder)
const STYLE_IMPORT_RE = /^import[ \t]+['"]\.\/style['"];?[ \t]*\r?\n/gm

function writeIfChanged(path, next) {
  if (existsSync(path) && readFileSync(path, 'utf8') === next) return false
  writeFileSync(path, next)
  return true
}

let styleWrites = 0
let indexWrites = 0

// Generate style.ts (idempotent: skip write when content is unchanged)
for (const entry of manifest) {
  const lines = entry.sheets.map(
    (sheet) => `import '${toComponentStyleImport(src, entry.folder, sheet)}'`,
  )
  if (writeIfChanged(join(compsDir, entry.folder, 'style.ts'), `${lines.join('\n')}\n`)) {
    styleWrites += 1
  }
}

// Ensure a single `import './style'` at the top of index.ts when style.ts exists
for (const c of comps) {
  const indexPath = join(compsDir, c, 'index.ts')
  const stylePath = join(compsDir, c, 'style.ts')
  if (!existsSync(indexPath)) continue

  const code = readFileSync(indexPath, 'utf8')
  const withoutStyleImports = code.replace(STYLE_IMPORT_RE, '')
  const next = existsSync(stylePath)
    ? `import './style'\n${withoutStyleImports}`
    : withoutStyleImports

  if (writeIfChanged(indexPath, next)) {
    indexWrites += 1
  }
}

console.log(
  `Prepared on-demand styles: ${comps.length} components` +
    ` (${styleWrites} style.ts, ${indexWrites} index.ts updated)`,
)
