import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-CRYPTO-002';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('insecure-random rule', () => {
  it('flags a token generated with Math.random()', async () => {
    const project = makeTempProject({
      'src/reset.js': [
        'const resetToken = Math.random().toString(36).slice(2);',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags an otp property generated with Math.random()', async () => {
    const project = makeTempProject({
      'src/otp.js': [
        'const session = { otp: Math.floor(Math.random() * 1000000) };',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores Math.random() used for a non-security value', async () => {
    const project = makeTempProject({
      'src/ui.js': ['const scrollOffset = Math.random() * 100;'].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
