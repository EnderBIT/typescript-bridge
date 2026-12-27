import { ScriptKind } from './typescript71/enums/scriptKind.js'

const kinds: Readonly<Record<string, ScriptKind>> = {
  '.js': ScriptKind.JS,
  '.mjs': ScriptKind.JS,
  '.cjs': ScriptKind.JS,
  '.jsx': ScriptKind.JSX,
  '.ts': ScriptKind.TS,
  '.mts': ScriptKind.TS,
  '.cts': ScriptKind.TS,
  '.tsx': ScriptKind.TSX,
  '.json': ScriptKind.JSON,
}

// Declaration files can name another extension in between, as in `style.d.css.ts`. TypeScript
// only knows them in lower case.
const declarationExtension = /\.d(?:\.[^./]+)?\.ts$|\.d\.[cm]ts$/

/** The extension under which TypeScript parses a file of this name as `scriptKind`. */
export const extensionToParseAs = (fileName: string, scriptKind: ScriptKind) => {
  // In lower case, since TypeScript refuses `.TS` where file names are case-sensitive.
  const last = /\.[^./]+$/.exec(fileName.toLowerCase())?.[0] ?? ''
  const own = Object.hasOwn(kinds, last) ? last : '.ts'
  return scriptKind === ScriptKind.Unknown || scriptKind === kinds[own]
    ? (declarationExtension.exec(fileName)?.[0] ?? own)
    : (Object.keys(kinds).find((extension) => kinds[extension] === scriptKind) ?? own)
}
