import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-CRYPTO-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('weak-password-handling rule', () => {
  it('flags md5 hashing of passwords', async () => {
    const project = makeTempProject({
      'src/hash.js': [
        'const crypto = require("crypto");',
        '// password helper',
        'function hashPassword(pw) {',
        '  return crypto.createHash("md5").update(pw).digest("hex");',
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

  it('does not flag bcrypt-based hashing', async () => {
    const project = makeTempProject({
      'src/hash.js': [
        'const bcrypt = require("bcrypt");',
        'async function save(password) {',
        '  const hashed = await bcrypt.hash(password, 10);',
        '  await db.users.insert({ email: "a@b.c", password: hashed });',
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

  it('flags a raw password stored directly without hashing', async () => {
    const project = makeTempProject({
      'src/signup.js': [
        'async function createUser(req) {',
        '  await db.users.insert({ email: req.body.email, password: req.body.password });',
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
});
