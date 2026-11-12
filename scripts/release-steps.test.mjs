/* eslint-disable test/no-import-node-test -- Run by node --test in the root test script. */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertCleanStatus,
  assertNoPreStagedChanges,
  assertOnlyReleaseFiles,
  findUnexpectedReleaseFiles,
} from './release-steps.mjs'

const releasePaths = ['package.json', 'CHANGELOG.md', 'packages/setup/template']

describe('release working tree guards', () => {
  it('rejects a dirty working tree for mutating release steps', () => {
    assert.doesNotThrow(() => assertCleanStatus(' \n'))
    assert.throws(
      () => assertCleanStatus(' M src/components/Button/Button.vue'),
      /must be clean/,
    )
  })

  it('rejects pre-staged files instead of including them in a release commit', () => {
    assert.doesNotThrow(() => assertNoPreStagedChanges(''))
    assert.throws(
      () => assertNoPreStagedChanges('src/components/Button/Button.vue'),
      /Pre-staged changes/,
    )
  })

  it('allows only exact release files and their declared directory contents', () => {
    const files = [
      'package.json',
      'packages/setup/template/src/main.ts',
      'src/components/Button/Button.vue',
      'packages/setup/template-extra/file.ts',
    ]
    assert.deepEqual(findUnexpectedReleaseFiles(files, releasePaths), [
      'src/components/Button/Button.vue',
      'packages/setup/template-extra/file.ts',
    ])
    assert.throws(() => assertOnlyReleaseFiles(files, releasePaths), /outside the release file set/)
    assert.doesNotThrow(() => assertOnlyReleaseFiles(files.slice(0, 2), releasePaths))
  })
})
