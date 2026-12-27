import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { SyntaxKind } from '../src/ast'
import { API } from '../src/sync'

const commonJs = [
  'module.exports = 1',
  'module.exports = void 0',
  'exports.a = 1',
  'module.exports.a = 1',
  'exports["a"] = 1',
  'exports[`a`] = 1',
  'exports[1] = 1',
  'module["exports"] = 1',
  'module["exports"].a = 1',
  'const q = require("a")',
  'require(a)',
  'require?.("a")',
  'Object.defineProperty(exports, "a", { value: 1 })',
  'Object.defineProperty(module.exports, "a", { value: 1 })',
  'if (1) { exports.a = 1 }',
  'function f() { require("a") }',
  'exports.a = 1; require("a")',
  'exports.q = require("a")',
  'exports.f = function () { require("b") }',
  'exports.a = exports.b = 1',
  'const module = {}; module.exports = 1',
]
const other = [
  'const q = 1',
  'exports',
  'exports = 1',
  'exports.a',
  'exports.a += 1',
  'exports.a.b = 1',
  'exports[k] = 1',
  'exports[a.b] = 1',
  '(exports).a = 1',
  'const e = exports; e.x = 1',
  'module.a = 1',
  'this.a = 1',
  'require()',
  'require("a", 1)',
  'self.require("a")',
  'import("a")',
  'Object.defineProperty(exports, k, {})',
  'Object.defineProperty(exports, "a")',
  'Object.defineProperty(exports.a, "a", {})',
  'export {}; module.exports = 1',
  'import "a"; require("a")',
]

let directory: string
beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'tsb-commonjs-'))
  for (const [index, text] of [...commonJs, ...other].entries()) {
    writeFileSync(join(directory, `${index}.js`), text)
  }
  writeFileSync(join(directory, 'typescript.ts'), 'module.exports = 1')
})
afterAll(() => rmSync(directory, { recursive: true, force: true }))

const indicatorsOn = (version: string) => {
  using api = new API({ cwd: directory, typescript: `typescript-${version}` })
  const indicatorsOf = (texts: readonly string[], fileNameOf: (index: number) => string) => {
    using program = api.createProgram(
      texts.map((_, index) => fileNameOf(index)),
      { allowJs: true, noLib: true, types: [] },
    )
    return texts.map((text, index) => {
      const node = program.getSourceFile(fileNameOf(index))?.commonJsModuleIndicator
      return node && `${SyntaxKind[node.kind]} ${text.slice(node.pos, node.end)}`
    })
  }
  return {
    commonJs: indicatorsOf(commonJs, (index) => `${index}.js`),
    other: indicatorsOf(other, (index) => `${commonJs.length + index}.js`),
    typescript: indicatorsOf(['module.exports = 1'], () => 'typescript.ts'),
  }
}

it.each(['4.9', '5.0', '5.9', '6.0', '7.0'])(
  'finds what makes a file a CommonJS module as TypeScript 7.1 does on TypeScript %s',
  (version) => {
    const expected = indicatorsOn('7.1')
    expect(expected.commonJs).not.toContain(undefined)
    expect(new Set([...expected.other, ...expected.typescript])).toEqual(new Set([undefined]))
    expect(indicatorsOn(version)).toEqual(expected)
  },
)
