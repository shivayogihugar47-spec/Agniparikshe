import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-CONF-001';

function hasRule(findings: { ruleId: string }[]): boolean {
  return findings.some((f) => f.ruleId === RULE);
}

describe('cors-misconfig rule', () => {
  it('flags cors() enabled with no options', async () => {
    const project = makeTempProject({
      'src/server.js': ['app.use(cors());'].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags a wildcard origin with credentials', async () => {
    const project = makeTempProject({
      'src/server.js': ['app.use(cors({ origin: true, credentials: true }));'].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('flags a wildcard Access-Control-Allow-Origin header', async () => {
    const project = makeTempProject({
      'src/headers.js': ["const headers = { 'Access-Control-Allow-Origin': '*' };"].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(true);
    } finally {
      project.cleanup();
    }
  });

  it('ignores a fixed allow-list origin', async () => {
    const project = makeTempProject({
      'src/server.js': ["app.use(cors({ origin: 'https://app.example.com' }));"].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(hasRule(result.findings)).toBe(false);
    } finally {
      project.cleanup();
    }
  });
});
