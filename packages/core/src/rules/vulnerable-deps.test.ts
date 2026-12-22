import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-DEP-002';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('vulnerable-deps rule', () => {
  it('flags a dependency pinned below its fixed version', async () => {
    const project = makeTempProject({
      'package.json': [
        '{',
        '  "name": "app",',
        '  "dependencies": {',
        '    "lodash": "4.17.20"',
        '  }',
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

  it('ignores dependencies at or above the fixed version', async () => {
    const project = makeTempProject({
      'package.json': [
        '{',
        '  "name": "app",',
        '  "dependencies": {',
        '    "lodash": "4.17.21",',
        '    "express": "^4.19.2"',
        '  }',
        '}',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });

  it('ignores version ranges it cannot resolve', async () => {
    const project = makeTempProject({
      'package.json': [
        '{',
        '  "name": "app",',
        '  "dependencies": {',
        '    "lodash": "latest"',
        '  }',
        '}',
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
