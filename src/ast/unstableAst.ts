import type { FileReference } from '../typescript71/dist/ast/ast'
import { LanguageVariant } from '../typescript71/enums/languageVariant.js'
import { NodeFlags } from '../typescript71/enums/nodeFlags.js'
import { ScriptKind } from '../typescript71/enums/scriptKind.js'
import { SyntaxKind } from '../typescript71/enums/syntaxKind.js'
import { TokenFlags } from '../typescript71/enums/tokenFlags.js'
import { createForeignAst, type DataProperty, type ForeignNode } from './createForeignAst'
import { createEnumTranslator, createFlagTranslator } from './enumTranslator'

type EnumObject = Readonly<Record<string, string | number>>

/** The enums of `typescript/unstable/ast` (TypeScript 7.0) that presenting its AST needs. */
export type UnstableAstModule = {
  SyntaxKind: EnumObject
  NodeFlags: EnumObject
  TokenFlags: EnumObject
  LanguageVariant: EnumObject
  ScriptKind: EnumObject
}

type UnstableNode = ForeignNode & Readonly<Record<string, unknown>>

type UnstableTypeLiteral = UnstableNode & {
  forEachChild: (visit: (child: ForeignNode) => void) => void
}

type UnstableSourceFile = UnstableNode & {
  getLineStarts: () => readonly number[]
}

/**
 * Presents TypeScript 7.0's syntax trees with TypeScript 7.1's AST shape. 7.0 nodes
 * already have 7.1's property names, so only enum values need translating.
 */
export const createUnstableAst = (module: UnstableAstModule) => {
  const syntaxKindOf = createEnumTranslator(
    module.SyntaxKind,
    SyntaxKind as unknown as EnumObject,
    SyntaxKind.Unknown,
  )
  const foreignSyntaxKindOf = createEnumTranslator(
    SyntaxKind as unknown as EnumObject,
    module.SyntaxKind,
    module.SyntaxKind.Unknown as number,
  )
  const nodeFlagsOf = createFlagTranslator(
    module.NodeFlags,
    NodeFlags as unknown as EnumObject,
  ) as (flags: number) => NodeFlags
  const tokenFlagsOf = createFlagTranslator(module.TokenFlags, TokenFlags as unknown as EnumObject)
  const languageVariantOf = createEnumTranslator(
    module.LanguageVariant,
    LanguageVariant as unknown as EnumObject,
    LanguageVariant.Standard,
  )
  const scriptKindOf = createEnumTranslator(
    module.ScriptKind,
    ScriptKind as unknown as EnumObject,
    ScriptKind.Unknown,
  )

  const dataOf = (node: ForeignNode, _kind: SyntaxKind, property: DataProperty): unknown => {
    const value = (node as UnstableNode)[property]
    switch (property) {
      case 'operator':
      case 'token':
      case 'keyword':
      case 'keywordToken':
      case 'phaseModifier':
        return value === undefined ? undefined : syntaxKindOf(value as number)
      case 'templateFlags':
      case 'tokenFlags':
        return value === undefined ? undefined : tokenFlagsOf(value as number)
      default:
        return value
    }
  }

  // 7.0 only gives the first tag of a type literal by name, while its `forEachChild` visits all.
  const propertyTags = new WeakMap<ForeignNode, readonly ForeignNode[]>()
  const propertyTagsOf = (typeLiteral: UnstableTypeLiteral) => {
    const known = propertyTags.get(typeLiteral)
    if (known !== undefined) return known
    const tags: ForeignNode[] = []
    typeLiteral.forEachChild((tag) => {
      tags.push(tag)
    })
    const { pos, end } = typeLiteral
    const list = Object.assign(tags, { pos, end, hasTrailingComma: false })
    propertyTags.set(typeLiteral, list)
    return list
  }

  const names = new WeakMap<ForeignNode, { fileName: string; path: string }>()
  const nameOf = (sourceFile: ForeignNode) =>
    names.get(sourceFile) ?? (sourceFile as ForeignNode & { fileName: string; path: string })

  const ast = createForeignAst({
    kindOf: (node) => syntaxKindOf(node.kind),
    posOf: (node) => node.pos,
    nodeFlagsOf: (node) => nodeFlagsOf(node.flags),
    childOf: (node, kind, property) =>
      kind === SyntaxKind.JSDocTypeLiteral && property === 'jsdocPropertyTags'
        ? propertyTagsOf(node as UnstableTypeLiteral)
        : (node as UnstableNode)[property],
    dataOf,
    sourceFile: {
      fileName: (sourceFile) => nameOf(sourceFile).fileName,
      path: (sourceFile) => nameOf(sourceFile).path,
      text: (sourceFile) => (sourceFile as UnstableNode).text as string,
      languageVariant: (sourceFile) =>
        languageVariantOf((sourceFile as UnstableNode).languageVariant as number),
      scriptKind: (sourceFile) => scriptKindOf((sourceFile as UnstableNode).scriptKind as number),
      isDeclarationFile: (sourceFile) => (sourceFile as UnstableNode).isDeclarationFile === true,
      fileReferences: (sourceFile, list) =>
        ((sourceFile as UnstableNode)[list] as readonly FileReference[] | undefined) ?? [],
      recorded: (sourceFile, property) => (sourceFile as UnstableNode)[property],
      getLineStarts: (sourceFile) => (sourceFile as UnstableSourceFile).getLineStarts(),
    },
  })
  /** Presents a source file under another name than the one it was parsed with. */
  const wrapSourceFileAs = (sourceFile: ForeignNode, fileName: string, path: string) => {
    names.set(sourceFile, { fileName, path })
    return ast.wrapSourceFile(sourceFile)
  }
  return { ...ast, wrapSourceFileAs, syntaxKindOf, foreignSyntaxKindOf }
}

export type UnstableAst = ReturnType<typeof createUnstableAst>
