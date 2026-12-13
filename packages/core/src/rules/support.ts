import ts from 'typescript';

/** 1-based line number for a character position. */
export function lineOf(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

/** Keep the first 4 characters, hide the rest. */
export function maskSecret(value: string): string {
  if (value.length <= 4) return '*'.repeat(value.length);
  return value.slice(0, 4) + '*'.repeat(value.length - 4);
}

/** The offending line plus at most one line of context on each side. */
export function contextLines(text: string, startLine: number, endLine: number): string {
  const lines = text.split(/\r?\n/);
  const from = Math.max(0, startLine - 2);
  const to = Math.min(lines.length, endLine + 1);
  return lines.slice(from, to).join('\n');
}

/** Name used for a property/identifier node, if any. */
export function propOrIdentName(node: ts.Node): string | undefined {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return node.text;
  return undefined;
}

/** Rightmost name of a call target, e.g. `db.users.insert` -> "insert". */
export function calleeName(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  if (ts.isCallExpression(expr)) return calleeName(expr.expression);
  return undefined;
}
