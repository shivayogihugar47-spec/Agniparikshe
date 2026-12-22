import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const PRIVATE_KEY_RULE = 'AGNI-SEC-003';
const JWT_SECRET_RULE = 'AGNI-SEC-004';

function hasRule(findings: { ruleId: string }[], rule: string): boolean {
  return findings.some((f) => f.ruleId === rule);
}

describe('committed-keys rules', () => {
  it('flags a committed PEM private key', async () => {
    const project = makeTempProject({
      'keys/server.key': '-----BEGIN RSA PRIVATE KEY-----\nMIIfakefakefake\n-----END RSA PRIVATE KEY-----\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings, PRIVATE_KEY_RULE)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags a hardcoded JWT signing secret', async () => {
    const project = makeTempProject({
      'src/auth.js': ["const jwtSecret = 'super_secret_signing_key_123';"].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings, JWT_SECRET_RULE)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags jwt.sign called with a literal secret', async () => {
    const project = makeTempProject({
      'src/auth.js': [
        "const token = jwt.sign(payload, 'hardcoded_secret_value_123');",
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings, JWT_SECRET_RULE)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores secrets loaded from the environment', async () => {
    const project = makeTempProject({
      'src/auth.js': [
        'const jwtSecret = process.env.JWT_SECRET;',
        'const token = jwt.sign(payload, jwtSecret);',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings, PRIVATE_KEY_RULE)).toBe(false);
      expect(hasRule(result.findings, JWT_SECRET_RULE)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
