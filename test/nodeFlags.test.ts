import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { type Node, NodeFlags, SyntaxKind } from '../src/ast'
import { API } from '../src/sync'

const documented = [
  '/** variable */',
  'const a = 1',
  '/** second variable */',
  'let b',
  'class A {',
  '  /** method */',
  '  m() {',
  '    /** statement */',
  '    return 1',
  '  }',
  '  static { }',
  '}',
  '/** parameter */',
  'function f(/** p */ p) { if (p) return 1 }',
  '/** condition */',
  'if (a) b = 2',
  '',
].join('\n')

const files = {
  'errors.ts':
    'function f() { return ( }\nconst a = ;\nclass C { x = }\nconst fine = { b: 1 }\nconst c = ;\n',
  'errors.js': 'const a = ;\nconst fine = { b: 1 }\nconst c = ;\n',
  'documented.ts': documented,
  'documented.js': documented,
  'containers.ts': [
    'export function implicit(a: any) { if (a) return 1 }',
    'declare module "m" { const z: 1 }',
    'export class C { static y = 1; static { C.y } }',
    'export namespace N { export const q = 1 }',
    'export async function k() { await 1 }',
    '',
  ].join('\n'),
}

let directory: string
beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'tsb-node-flags-'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(directory, name), text)
})
afterAll(() => rmSync(directory, { recursive: true, force: true }))

const flagsOn = (version: string) => {
  using api = new API({ cwd: directory, typescript: `typescript-${version}` })
  using program = api.createProgram(Object.keys(files), { allowJs: true, types: [] })
  return Object.keys(files).flatMap((name) => {
    const collect = (node: Node): string[] => {
      const children: string[] = []
      const visit = (child: Node) => {
        children.push(...collect(child))
      }
      node.forEachChild(visit)
      node.jsDoc?.forEach(visit)
      const flags = Object.keys(NodeFlags).filter((bit) => (Number(bit) & node.flags) !== 0)
      const names = flags
        .filter((bit) => Math.log2(Number(bit)) % 1 === 0)
        .map((bit) => NodeFlags[Number(bit)])
      return [`${name} ${SyntaxKind[node.kind]}@${node.pos}: ${names.join()}`, ...children]
    }
    const sourceFile = program.getSourceFile(name)
    return sourceFile ? collect(sourceFile) : []
  })
}

it.each(['4.9', '5.0', '5.9', '6.0', '7.0'])(
  'gives nodes the flags of TypeScript 7.1 on TypeScript %s',
  (version) => {
    const expected = flagsOn('7.1')
    for (const flag of ['ThisNodeOrAnySubNodesHasError', 'HasJSDoc', 'HasImplicitReturn']) {
      expect(expected.join('\n')).toContain(flag)
    }
    expect(flagsOn(version)).toEqual(expected)
  },
)
