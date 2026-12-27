import { ScriptKind } from './typescript71/enums/scriptKind.js'

const kinds: Readonly<Record<string, ScriptKind>> = {
  '.js': ScriptKind.JS,
  '.jsx': ScriptKind.JSX,
  '.ts': ScriptKind.TS,
  '.tsx': ScriptKind.TSX,
  '.json': ScriptKind.JSON,
}

/** The extension under which TypeScript parses a file of this name as `scriptKind`. */
export const extensionToParseAs = (fileName: string, scriptKind: ScriptKind) => {
  // A declaration file can name another extension in between, as in `style.d.css.ts`.
  const [own = '.ts'] =
    /(?:\.d(?:\.[^./]+)?\.ts|(?:\.d)?\.[cm]ts|\.[cm]?js|\.jsx|\.tsx?|\.json)$/i.exec(fileName) ?? []
  const ownKind = kinds[own.toLowerCase().replace(/^.*\.[cm]?(?=[^.]+$)/, '.')]
  if (scriptKind === ScriptKind.Unknown || scriptKind === ownKind) return own
  return Object.keys(kinds).find((extension) => kinds[extension] === scriptKind) ?? own
}
