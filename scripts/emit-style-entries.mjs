import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createComponentStyleManifest } from './component-style-manifest.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const src = join(root, 'src')



function toSlug(folder) {
  return folder
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z\d])([A-Z])/g, '$1-$2')
    .toLowerCase()
}

const entries = createComponentStyleManifest(src).map((entry) => ({
  ...entry,
  slug: toSlug(entry.folder),
}))

function copyCss(rel) {
  const from = join(src, rel)
  if (!existsSync(from)) return false
  const to = join(dist, rel)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  return true
}

const copied = new Set()
for (const entry of entries) {
  for (const sheet of entry.sheets) {
    if (copied.has(sheet)) continue
    if (copyCss(sheet)) copied.add(sheet)
  }

  mkdirSync(join(dist, entry.slug), { recursive: true })
  const imports = entry.sheets.map((sheet) => `import '../${sheet}'`).join('\n')
  writeFileSync(join(dist, entry.slug, 'style.js'), `${imports}\n`)
  const bundled = entry.sheets
    .filter((sheet) => existsSync(join(src, sheet)))
    .map((sheet) => readFileSync(join(src, sheet), 'utf8'))
    .join('\n')
  writeFileSync(join(dist, entry.slug, 'style.css'), bundled)

  const indexPath = join(dist, entry.slug, 'index.js')
  let indexCode = readFileSync(indexPath, 'utf8').replace(/^import '\.\/style\.js'\r?\n/, '')
  if (!/import\s+['"]\.\/style\.js['"]/.test(indexCode)) {
    indexCode = `import './style.js'\n${indexCode}`
  }
  writeFileSync(indexPath, indexCode)
}

rmSync(join(dist, 'styles.js'), { force: true })
rmSync(join(dist, 'assets'), { recursive: true, force: true })

console.log(`Emitted style entries for ${entries.map((entry) => entry.slug).join(', ')}`)
