/* eslint-disable test/no-import-node-test -- Run by node --test in the root test script. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  buildComponentDependencyGraph,
  createComponentStyleManifest,
  toComponentStyleImport,
} from './component-style-manifest.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function writeFixture(root, path, content = '') {
  const filePath = join(root, path)
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, content)
}

function manifestEntry(manifest, folder) {
  const entry = manifest.find((candidate) => candidate.folder === folder)
  assert.ok(entry, `Missing manifest entry for ${folder}`)
  return entry
}

describe('component style manifest', () => {
  it('collects nested runtime imports and transitive dependencies without test or type-only imports', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'morya-style-graph-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const compsDir = join(root, 'components')

    writeFixture(compsDir, 'Alpha/Alpha.vue', `
      <script setup lang="ts">
      import Beta from '../Beta/Beta.vue'
      import type { GammaProps } from '../Gamma/types'
      </script>
    `)
    writeFixture(compsDir, 'Alpha/nested/Editor.vue', `
      <script setup lang="ts">
      import Gamma from '../../Gamma/Gamma.vue'
      </script>
    `)
    writeFixture(compsDir, 'Alpha/Alpha.test.ts', "import Ignored from '../Ignored/Ignored.vue'")
    writeFixture(compsDir, 'Alpha/docs/Example.vue', "<script setup>import Ignored from '../../Ignored/Ignored.vue'</script>")
    writeFixture(compsDir, 'Alpha/index.ts', "export { default as Ignored } from '../Ignored/Ignored.vue'")
    writeFixture(compsDir, 'Alpha/nested/index.ts', "export { default as Nested } from '../../Nested/Nested.vue'")
    writeFixture(compsDir, 'Alpha/style.ts', "import '../Ignored/styles.css'")
    writeFixture(compsDir, 'Beta/Beta.vue', "<script setup>const Delta = () => import('../Delta/Delta.vue')</script>")
    writeFixture(compsDir, 'Gamma/Gamma.vue', "<script setup>import Delta from '../Delta/Delta.vue'</script>")
    writeFixture(compsDir, 'Delta/Delta.vue', '<template><span /></template>')
    writeFixture(compsDir, 'Ignored/Ignored.vue', '<template><span /></template>')
    writeFixture(compsDir, 'Nested/Nested.vue', '<template><span /></template>')

    const graph = buildComponentDependencyGraph(compsDir)
    assert.deepEqual(graph.direct.Alpha, ['Beta', 'Gamma', 'Nested'])
    assert.deepEqual(graph.dependencies.Alpha, ['Delta', 'Beta', 'Gamma', 'Nested'])
    assert.equal(graph.dependencies.Alpha.includes('Ignored'), false)
    assert.equal(graph.dependencies.Alpha.includes('Alpha'), false)
  })

  it('includes Table nested render dependencies and their transitive styles', () => {
    const manifest = createComponentStyleManifest(join(repoRoot, 'src'))
    const table = manifestEntry(manifest, 'Table')
    const expected = [
      'Button',
      'Checkbox',
      'Icon',
      'Input',
      'Loading',
      'Pagination',
      'Popover',
      'Scrollbar',
      'Select',
      'Tooltip',
    ]

    for (const dependency of expected) {
      assert.ok(
        table.sheets.includes(`components/${dependency}/styles.css`),
        `Table is missing ${dependency} styles`,
      )
    }
    for (const sheet of [
      'shared/styles/control-suffix.css',
      'shared/styles/control-affix-icon.css',
      'shared/styles/select-overlay.css',
    ]) {
      assert.ok(table.sheets.includes(sheet), `Table is missing transitive ${sheet}`)
    }
    assert.equal(table.sheets.at(-1), 'components/Table/styles.css')
  })

  it('does not leak ConfigProvider test fixtures into production styles', () => {
    const manifest = createComponentStyleManifest(join(repoRoot, 'src'))
    const provider = manifestEntry(manifest, 'ConfigProvider')

    assert.deepEqual(provider.directDependencies, [])
    for (const dependency of ['Button', 'Input', 'Space']) {
      assert.equal(provider.sheets.includes(`components/${dependency}/styles.css`), false)
    }
  })

  it('does not treat SplitButton type-only imports as runtime dependencies', () => {
    const manifest = createComponentStyleManifest(join(repoRoot, 'src'))
    const splitButton = manifestEntry(manifest, 'SplitButton')

    assert.deepEqual(splitButton.directDependencies, ['Icon'])
    assert.ok(splitButton.sheets.includes('components/Icon/styles.css'))
    assert.equal(splitButton.sheets.includes('components/Button/styles.css'), false)
  })

  it('creates stable relative imports for generated style entries', () => {
    const srcDir = join(repoRoot, 'src')
    assert.equal(
      toComponentStyleImport(srcDir, 'Table', 'components/Button/styles.css'),
      '../Button/styles.css',
    )
    assert.equal(toComponentStyleImport(srcDir, 'Table', 'components/Table/styles.css'), './styles.css')
    assert.equal(toComponentStyleImport(srcDir, 'Table', 'theme/styles.css'), '../../theme/styles.css')
  })
})
