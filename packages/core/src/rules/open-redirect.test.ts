import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-007';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('open-redirect rule', () => {
  it('flags res.redirect() to a user-supplied target', async () => {
    const project = makeTempProject({
      'src/auth.js': [
        "app.get('/go', (req, res) => {",
        '  res.redirect(req.query.next);',
        '});',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags NextResponse.redirect to a user-supplied URL', async () => {
    const project = makeTempProject({
      'src/app/go/route.ts': [
        'export async function GET(request: Request) {',
        '  const target = request.headers.get("x-target");',
        '  return NextResponse.redirect(target);',
        '}',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores a redirect to a fixed path', async () => {
    const project = makeTempProject({
      'src/auth.js': [
        "app.get('/go', (req, res) => {",
        "  res.redirect('/dashboard');",
        '});',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
