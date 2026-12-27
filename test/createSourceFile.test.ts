import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type Node, type SourceFile, SyntaxKind } from '../src/ast'
import { API as AsyncAPI } from '../src/async'
import { API, type CreateSourceFileOptions, ScriptKind } from '../src/sync'

const olderVersions = ['4.9', '5.0', '5.9', '6.0', '7.0'] as const

const sources: readonly [fileName: string, text: string, options?: CreateSourceFileOptions][] = [
  ['a.ts', 'import x from "y"; import("z"); let a: typeof import("q")\n'],
  ['a.ts', 'function f(a: any) { if (a) return 1 }\nnamespace N { export const q = 1 }\n'],
  ['a.ts', 'const = ;\nclass C { x = }\n'],
  ['a.ts', ''],
  ['a.ts', '\uFEFFconst a = 1'],
  ['a.ts', '#!/usr/bin/env node\r\nlet a\r\n'],
  ['a.ts', 'import.meta'],
  ['a.ts', 'module.exports = 1'],
  ['a.tsx', 'const a = <div>{1}</div>'],
  ['a.js', 'const q = require("a")\nmodule.exports = q\n'],
  ['a.jsx', '<a/>'],
  ['a.mjs', 'export {}'],
  ['a.cts', 'const a = 1'],
  ['a.mts', 'const a = 1'],
  ['a.d.ts', 'declare const x: 1'],
  ['a.d.mts', 'export declare const x: 1'],
  ['a.d.css.ts', 'declare const x: 1'],
  ['a.json', '{ "a": [1, true, null] }'],
  ['a.txt', 'const a: 1 = 1'],
  ['Makefile', 'const a: 1 = 1'],
  ['A.TS', 'const a: 1 = 1'],
  ['A.D.TS', 'declare const x: 1'],
  ['A.TSX', '<a/>'],
  ['A.JSON', '{}'],
  ['../Sub/B.ts', 'const a = 1'],
  ['/abs/a.ts', 'const a = 1'],
  ['a.ts', 'const a = <div/>', { scriptKind: ScriptKind.TSX }],
  ['a.ts', 'let a: number', { scriptKind: ScriptKind.JS }],
  ['a.js', 'let a: number', { scriptKind: ScriptKind.TS }],
  ['a.vue', '<a/>', { scriptKind: ScriptKind.JSX }],
  ['a.vue', '{ "a": 1 }', { scriptKind: ScriptKind.JSON }],
  ['a.json', 'const a = 1', { scriptKind: ScriptKind.TS }],
  ['a.ts', 'const a = 1', { scriptKind: ScriptKind.Unknown }],
]

const treeOf = (node: Node): unknown[] => {
  const children: unknown[] = []
  node.forEachChild((child) => {
    children.push(treeOf(child))
  })
  return [SyntaxKind[node.kind], node.pos, node.end, node.flags, ...children]
}

const describeFile = (sourceFile: SourceFile) => ({
  fileName: sourceFile.fileName,
  path: sourceFile.path,
  text: sourceFile.text,
  scriptKind: sourceFile.scriptKind,
  languageVariant: sourceFile.languageVariant,
  isDeclarationFile: sourceFile.isDeclarationFile,
  imports: sourceFile.imports.map(({ pos }) => pos),
  isModule: sourceFile.externalModuleIndicator !== undefined,
  isCommonJs: sourceFile.commonJsModuleIndicator !== undefined,
  tree: treeOf(sourceFile),
})

let directory: string
beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'tsb-create-source-file-'))
  writeFileSync(join(directory, 'utf8.ts'), 'export const text = "é"')
  writeFileSync(join(directory, 'bom.ts'), '\uFEFFexport const text = "é"')
  writeFileSync(join(directory, 'utf16.ts'), '\uFEFFexport const text = "é"', 'utf16le')
  const bigEndian = Buffer.from('\uFEFFexport const text = "é"', 'utf16le').swap16()
  writeFileSync(join(directory, 'utf16be.ts'), bigEndian)
})
afterAll(() => rmSync(directory, { recursive: true, force: true }))

const openAPI = (version: string) =>
  new API({ cwd: directory, typescript: `typescript-${version}` })

const describeAll = (version: string) => {
  using api = openAPI(version)
  return sources.map(([fileName, text, options]) => {
    using file = api.createSourceFile(fileName, text, options)
    return { given: [fileName, text, options], ...describeFile(file.sourceFile) }
  })
}

describe('createSourceFile', () => {
  const expected = (() => {
    let described: ReturnType<typeof describeAll> | undefined
    return () => {
      described ??= describeAll('7.1')
      return described
    }
  })()

  it.each(olderVersions)('parses as TypeScript 7.1 does on TypeScript %s', (version) => {
    // 4.9 does not know declaration files for other extensions, such as `a.d.css.ts`.
    const isKnown = ({ given }: { given: readonly unknown[] }) =>
      version !== '4.9' || given[0] !== 'a.d.css.ts'
    expect(describeAll(version).filter(isKnown)).toEqual(expected().filter(isKnown))
  })
})

describe.each([...olderVersions, '7.1'])('single files on TypeScript %s', (version) => {
  it('reads files in the encoding of their byte order mark', () => {
    using api = openAPI(version)
    const uri = pathToFileURL(join(directory, 'utf8.ts')).href
    for (const file of ['utf8.ts', 'bom.ts', 'utf16.ts', 'utf16be.ts', { uri }]) {
      using read = api.createSourceFileFromFile(file)
      expect(read.sourceFile.text).toBe('export const text = "é"')
    }
    using asJavaScript = api.createSourceFileFromFile('utf8.ts', { scriptKind: ScriptKind.JS })
    expect(asJavaScript.sourceFile.scriptKind).toBe(ScriptKind.JS)
  })

  it('rejects a missing file, an empty name and an unknown script kind', () => {
    using api = openAPI(version)
    expect(() => api.createSourceFileFromFile('missing.ts')).toThrow(
      /could not read file ".*missing\.ts"/,
    )
    expect(() => api.createSourceFile('', '1')).toThrow('fileName must not be empty')
    const scriptKind = 99 as ScriptKind
    expect(() => api.createSourceFile('a.ts', '1', { scriptKind })).toThrow('invalid scriptKind 99')
  })

  it.skipIf(version === '7.1')('survives half of a surrogate pair', () => {
    using api = openAPI(version)
    using file = api.createSourceFile('a.ts', 'let a = "\ud800"; let b')
    expect(file.sourceFile.statements.map(({ pos, end }) => [pos, end])).toEqual([
      [0, 12],
      [12, 18],
    ])
    expect(
      api.parseConfigFileTextToJson('tsconfig.json', '{ "a": "\ud800" }').error,
    ).toBeUndefined()
    expect(api.parseConfigFileTextToJson('tsconfig.json', '{ "a": 1 }').config).toEqual({ a: 1 })
  })

  it('keeps the tree readable after the file and the API are gone', () => {
    const api = openAPI(version)
    const file = api.createSourceFile('a.ts', 'const a = { b: [1] }')
    const before = treeOf(file.sourceFile)
    file.dispose()
    file.dispose()
    api.close()
    expect(treeOf(file.sourceFile)).toEqual(before)
    expect(() => api.createSourceFile('a.ts', '1')).toThrow('This API has been disposed.')
  })

  it('does not change what a program reads from a file of the same name', () => {
    using api = openAPI(version)
    api.createSourceFile('utf8.ts', 'const other = 1').dispose()
    using program = api.createProgram(['utf8.ts'], { noLib: true, types: [] })
    expect(program.getSourceFile('utf8.ts')?.text).toContain('export const text')
  })
})

it('parses single files through the asynchronous API', async () => {
  await using api = new AsyncAPI({ cwd: directory, typescript: 'typescript-5.9' })
  await using created = await api.createSourceFile('a.ts', 'const a = 1')
  expect(created.sourceFile.statements).toHaveLength(1)
  await using read = await api.createSourceFileFromFile('utf8.ts')
  expect(read.sourceFile.text).toContain('text')
  await expect(api.createSourceFileFromFile('missing.ts')).rejects.toThrow('could not read file')
})
