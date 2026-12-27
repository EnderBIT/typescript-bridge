import { disposeSymbol } from './disposeSymbol'
import type { SourceFile } from './typescript71/dist/ast/ast'
import type { ScriptKind } from './typescript71/enums/scriptKind.js'

export type CreateSourceFileOptions = {
  /** How to parse the text. By default the extension of the file name decides. */
  scriptKind?: ScriptKind | undefined
}

/**
 * A source file that belongs to no program, as TypeScript 7.1's `RetainedSourceFile`.
 *
 * `dispose()` lets TypeScript release its side of the file. The syntax tree itself stays readable
 * afterwards, also when the API is closed.
 */
export type RetainedSourceFile = {
  readonly sourceFile: SourceFile
  dispose: () => void
  [disposeSymbol]: () => void
}

/** Presents a tree that lives in this process, where nothing is left to release. */
export const retainedInProcess = (sourceFile: SourceFile): RetainedSourceFile => ({
  sourceFile,
  dispose: () => {},
  [disposeSymbol]: () => {},
})
