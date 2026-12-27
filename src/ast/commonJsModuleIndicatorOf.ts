import type { Expression, Node, SourceFile } from '../typescript71/dist/ast/ast'
import {
  isBinaryExpression,
  isCallExpression,
  isElementAccessExpression,
  isIdentifier,
  isNoSubstitutionTemplateLiteral,
  isNumericLiteral,
  isPropertyAccessExpression,
  isStringLiteral,
} from '../typescript71/dist/ast/is.js'
import { ScriptKind } from '../typescript71/enums/scriptKind.js'
import { SyntaxKind } from '../typescript71/enums/syntaxKind.js'

const isNamed = (node: Node, name: string) => isIdentifier(node) && node.text === name

const isLiteralKey = (node: Node) =>
  isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node) || isNumericLiteral(node)

const isModuleExports = (node: Node) =>
  (isPropertyAccessExpression(node) &&
    isNamed(node.expression, 'module') &&
    isNamed(node.name, 'exports')) ||
  (isElementAccessExpression(node) &&
    isNamed(node.expression, 'module') &&
    isLiteralKey(node.argumentExpression) &&
    (node.argumentExpression as Expression & { text: string }).text === 'exports')

const isExports = (node: Node) => isNamed(node, 'exports') || isModuleExports(node)

const isExportTarget = (node: Node) =>
  isModuleExports(node) ||
  (isPropertyAccessExpression(node) && isIdentifier(node.name) && isExports(node.expression)) ||
  (isElementAccessExpression(node) &&
    isLiteralKey(node.argumentExpression) &&
    isExports(node.expression))

const isRequireCall = (node: Node) =>
  isCallExpression(node) && isNamed(node.expression, 'require') && node.arguments.length === 1

const isDefinePropertyOnExports = (node: Node) => {
  if (!isCallExpression(node) || node.arguments.length !== 3) return false
  const { expression: callee } = node
  const [target, key] = node.arguments
  return (
    isPropertyAccessExpression(callee) &&
    isNamed(callee.expression, 'Object') &&
    isNamed(callee.name, 'defineProperty') &&
    target !== undefined &&
    isExports(target) &&
    key !== undefined &&
    isLiteralKey(key)
  )
}

const isIndicator = (node: Node) =>
  (isBinaryExpression(node) &&
    node.operatorToken.kind === SyntaxKind.EqualsToken &&
    isExportTarget(node.left)) ||
  isRequireCall(node) ||
  isDefinePropertyOnExports(node)

// 7.1 takes the first node to end, so a `require` inside an export assignment comes first.
const firstIndicatorIn = (node: Node): Node | undefined =>
  node.forEachChild(firstIndicatorIn) ?? (isIndicator(node) ? node : undefined)

/**
 * The node that makes a JavaScript file a CommonJS module, as TypeScript 7.1 finds it. 7.0
 * does not tell, and the classic binder picks another node or none for some files.
 */
export const commonJsModuleIndicatorOf = (sourceFile: SourceFile) => {
  const { externalModuleIndicator, scriptKind } = sourceFile
  const isJavaScript = scriptKind === ScriptKind.JS || scriptKind === ScriptKind.JSX
  const isEsModule = externalModuleIndicator !== undefined && externalModuleIndicator !== true
  return isJavaScript && !isEsModule ? firstIndicatorIn(sourceFile) : undefined
}
