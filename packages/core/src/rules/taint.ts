import ts from 'typescript';

/** Matches a direct read of user-controlled input off a request-like object. */
export const REQ_SOURCE_RE =
  /\b(req|request|ctx|event)\s*\.\s*(body|query|params|headers|files?|url|path)\b/;
const REQ_ANY_RE = /\b(req|request|ctx|event)\s*\.\s*(body|query|params|headers|files?)/;

/** Nearest enclosing function-like node, or undefined at file scope. */
export function enclosingFunction(node: ts.Node): ts.Node | undefined {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (
      ts.isFunctionDeclaration(current) ||
      ts.isFunctionExpression(current) ||
      ts.isArrowFunction(current) ||
      ts.isMethodDeclaration(current)
    ) {
      return current;
    }
    current = current.parent;
  }
  return undefined;
}

/** Local identifiers bound to user input inside a scope (up to two hops). */
export function collectTaintedNames(scopeNode: ts.Node, sf: ts.SourceFile): Set<string> {
  const decls: ts.VariableDeclaration[] = [];
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node)) decls.push(node);
    ts.forEachChild(node, collect);
  };
  collect(scopeNode);

  const taint = new Set<string>();
  for (let pass = 0; pass < 2; pass++) {
    for (const decl of decls) {
      if (ts.isIdentifier(decl.name) && decl.initializer) {
        if (expressionTainted(decl.initializer, taint, sf)) taint.add(decl.name.text);
      } else if (
        ts.isObjectBindingPattern(decl.name) &&
        decl.initializer &&
        REQ_ANY_RE.test(decl.initializer.getText(sf))
      ) {
        for (const el of decl.name.elements) {
          if (ts.isIdentifier(el.name)) taint.add(el.name.text);
        }
      }
    }
  }
  return taint;
}

/** True when one expression references user input directly or via a tainted name. */
export function expressionTainted(expr: ts.Expression, taint: Set<string>, sf: ts.SourceFile): boolean {
  if (ts.isIdentifier(expr)) return taint.has(expr.text);
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) {
    if (REQ_SOURCE_RE.test(expr.getText(sf))) return true;
    return expressionTainted(expr.expression as ts.Expression, taint, sf);
  }
  if (ts.isCallExpression(expr)) {
    if (expressionTainted(expr.expression, taint, sf)) return true;
    return expr.arguments.some((arg) => expressionTainted(arg, taint, sf));
  }
  if (ts.isParenthesizedExpression(expr)) return expressionTainted(expr.expression, taint, sf);
  if (ts.isTemplateExpression(expr)) {
    return expr.templateSpans.some((span) => expressionTainted(span.expression, taint, sf));
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return expressionTainted(expr.left, taint, sf) || expressionTainted(expr.right, taint, sf);
  }
  return false;
}

/** True when anything inside the subtree references user input. */
export function subtreeTainted(node: ts.Node, taint: Set<string>, sf: ts.SourceFile): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isPropertyAccessExpression(n) && REQ_SOURCE_RE.test(n.getText(sf))) {
      found = true;
      return;
    }
    if (ts.isIdentifier(n) && taint.has(n.text)) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

/** True when a value is built by string joining or a template literal. */
export function isConcatenatedOrTemplate(expr: ts.Expression): boolean {
  if (ts.isTemplateExpression(expr)) return true;
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) return true;
  if (ts.isParenthesizedExpression(expr)) return isConcatenatedOrTemplate(expr.expression);
  return false;
}

/** Follow a plain identifier to its initializer, up to `depth` hops. */
export function resolveIdentifier(
  expr: ts.Expression,
  varMap: Map<string, ts.Expression>,
  depth: number,
): ts.Expression {
  if (depth <= 0) return expr;
  if (ts.isIdentifier(expr)) {
    const init = varMap.get(expr.text);
    if (init) return resolveIdentifier(init, varMap, depth - 1);
  }
  return expr;
}

/** Map of local variable name -> initializer inside a scope. */
export function collectInitializers(scopeNode: ts.Node): Map<string, ts.Expression> {
  const varMap = new Map<string, ts.Expression>();
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      varMap.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, collect);
  };
  collect(scopeNode);
  return varMap;
}
