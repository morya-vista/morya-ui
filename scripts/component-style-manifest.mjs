import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const SOURCE_FILE_RE = /\.(?:[cm]?[jt]sx?|vue)$/
const TEST_FILE_RE = /\.(?:test|spec)\.[^.]+$/
const BARREL_FILE_RE = /^index\.[cm]?[jt]sx?$/
const SKIPPED_DIRECTORIES = new Set(['__tests__', 'dist', 'docs', 'node_modules', 'test', 'tests'])
const SCRIPT_BLOCK_RE = /<script\b[^>]*>([\s\S]*?)<\/script>/gi

const PICKER_SUFFIX_COMPONENTS = new Set(['Select', 'TreeSelect', 'CascadeSelect'])
const SELECT_OVERLAY_COMPONENTS = new Set(['Select', 'AutoComplete', 'CascadeSelect', 'TreeSelect'])

function listComponentFolders(compsDir) {
  return readdirSync(compsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !SKIPPED_DIRECTORIES.has(entry.name))
    .map((entry) => entry.name)
    .sort()
}

function listImplementationFiles(directory, componentRoot = directory) {
  const files = []

  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) files.push(...listImplementationFiles(path, componentRoot))
      continue
    }
    if (!entry.isFile() || !SOURCE_FILE_RE.test(entry.name)) continue
    if (TEST_FILE_RE.test(entry.name) || entry.name.endsWith('.d.ts')) continue
    if ((directory === componentRoot && BARREL_FILE_RE.test(entry.name)) || entry.name === 'style.ts') continue
    files.push(path)
  }

  return files
}

function scriptKindFor(fileName) {
  if (/\.[cm]?tsx$/.test(fileName)) return ts.ScriptKind.TSX
  if (/\.[cm]?jsx$/.test(fileName)) return ts.ScriptKind.JSX
  if (/\.[cm]?js$/.test(fileName)) return ts.ScriptKind.JS
  return ts.ScriptKind.TS
}

function collectSpecifiersFromScript(script, fileName, specifiers) {
  const source = ts.createSourceFile(
    fileName,
    script,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(fileName),
  )

  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      if (!statement.importClause?.isTypeOnly && ts.isStringLiteral(statement.moduleSpecifier)) {
        specifiers.add(statement.moduleSpecifier.text)
      }
      continue
    }
    if (ts.isExportDeclaration(statement)) {
      if (!statement.isTypeOnly && statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
        specifiers.add(statement.moduleSpecifier.text)
      }
    }
  }

  function visit(node) {
    if (
      ts.isCallExpression(node)
      && node.expression.kind === ts.SyntaxKind.ImportKeyword
      && node.arguments.length === 1
      && ts.isStringLiteral(node.arguments[0])
    ) {
      specifiers.add(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

function collectRuntimeSpecifiers(filePath) {
  const text = readFileSync(filePath, 'utf8')
  const specifiers = new Set()

  if (!filePath.endsWith('.vue')) {
    collectSpecifiersFromScript(text, filePath, specifiers)
    return specifiers
  }

  let index = 0
  while (true) {
    const match = SCRIPT_BLOCK_RE.exec(text)
    if (!match) break
    collectSpecifiersFromScript(match[1], `${filePath}.script-${index}.ts`, specifiers)
    index += 1
  }
  SCRIPT_BLOCK_RE.lastIndex = 0
  return specifiers
}

function resolveComponentDependency(compsDir, components, filePath, specifier, currentFolder) {
  if (!specifier.startsWith('.')) return undefined
  const dependencyPath = resolve(dirname(filePath), specifier)
  const relativePath = relative(compsDir, dependencyPath)
  if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    return undefined
  }

  const [dependency] = relativePath.split(sep)
  if (dependency === currentFolder || !components.has(dependency)) return undefined
  return dependency
}

export function buildComponentDependencyGraph(compsDir) {
  const folders = listComponentFolders(compsDir)
  const components = new Set(folders)
  const direct = {}

  for (const folder of folders) {
    const dependencies = new Set()
    for (const filePath of listImplementationFiles(join(compsDir, folder))) {
      for (const specifier of collectRuntimeSpecifiers(filePath)) {
        const dependency = resolveComponentDependency(compsDir, components, filePath, specifier, folder)
        if (dependency) dependencies.add(dependency)
      }
    }
    direct[folder] = [...dependencies].sort()
  }

  const dependencies = {}
  for (const folder of folders) {
    const visited = new Set([folder])
    const ordered = []

    function visit(dependency) {
      if (visited.has(dependency)) return
      visited.add(dependency)
      for (const nested of direct[dependency] ?? []) visit(nested)
      ordered.push(dependency)
    }

    for (const dependency of direct[folder]) visit(dependency)
    dependencies[folder] = ordered
  }

  return { direct, dependencies }
}

function sharedStyleSheets(folder) {
  return [
    ...(PICKER_SUFFIX_COMPONENTS.has(folder)
      ? ['shared/styles/control-suffix.css', 'shared/styles/control-affix-icon.css']
      : []),
    ...(SELECT_OVERLAY_COMPONENTS.has(folder) ? ['shared/styles/select-overlay.css'] : []),
  ]
}

function ownStyleSheet(srcDir, folder) {
  const sheet = `components/${folder}/styles.css`
  return existsSync(join(srcDir, sheet)) ? [sheet] : []
}

export function createComponentStyleManifest(srcDir) {
  const compsDir = join(srcDir, 'components')
  const { direct, dependencies } = buildComponentDependencyGraph(compsDir)

  return Object.keys(direct).map((folder) => {
    const sheets = [
      'theme/styles.css',
      'styles/base.css',
      ...sharedStyleSheets(folder),
      ...dependencies[folder].flatMap((dependency) => [
        ...sharedStyleSheets(dependency),
        ...ownStyleSheet(srcDir, dependency),
      ]),
      ...ownStyleSheet(srcDir, folder),
    ]

    return {
      folder,
      directDependencies: direct[folder],
      dependencies: dependencies[folder],
      sheets: [...new Set(sheets)],
    }
  })
}

export function toComponentStyleImport(srcDir, folder, sheet) {
  const importPath = relative(join(srcDir, 'components', folder), join(srcDir, sheet)).split(sep).join('/')
  return importPath.startsWith('.') ? importPath : `./${importPath}`
}
