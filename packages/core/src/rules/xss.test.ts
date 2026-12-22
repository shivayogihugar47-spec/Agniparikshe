import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-INJ-004';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('xss rule', () => {
  it('flags dangerouslySetInnerHTML with non-literal html', async () => {
    const project = makeTempProject({
      'src/app/page.tsx': [
        'export default function Page({ html }: { html: string }) {',
        '  return <div dangerouslySetInnerHTML={{ __html: html }} />;',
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

  it('flags innerHTML assigned from user input', async () => {
    const project = makeTempProject({
      'src/client.js': [
        "app.get('/render', (req, res) => {",
        "  document.getElementById('out').innerHTML = req.query.q;",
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

  it('ignores static html strings', async () => {
    const project = makeTempProject({
      'src/app/page.tsx': [
        'export default function Page() {',
        "  return <div dangerouslySetInnerHTML={{ __html: '<b>safe</b>' }} />;",
        '}',
      ].join('\n'),
      'src/client.js': "document.getElementById('out').innerHTML = '<b>safe</b>';",
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
