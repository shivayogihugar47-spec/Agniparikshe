import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-SEC-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('exposed-secret rule', () => {
  it('flags a hardcoded secret assigned to a secret-named variable', async () => {
    const project = makeTempProject({
      'src/config.js': 'const API_KEY = "FAKE_do_not_use_0000000000000000";\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores env lookups, placeholders and unrelated strings', async () => {
    const project = makeTempProject({
      'src/config.js': [
        'const API_KEY = process.env.API_KEY;',
        'const TOKEN = "your_api_key_goes_here_placeholder";',
        'const greeting = "hello world this is a normal string";',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });

  it('flags a committed .env file that is not covered by .gitignore', async () => {
    const project = makeTempProject({
      '.env': 'DATABASE_URL=FAKE_do_not_use_0000000000000000\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('does not flag an env file covered by .gitignore', async () => {
    const project = makeTempProject({
      '.gitignore': '.env\n',
      '.env': 'DATABASE_URL=FAKE_do_not_use_0000000000000000\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
