import { describe, expect, it } from 'vitest';
import { scanProject } from '../scan';
import { makeTempProject } from '../test-utils';

const RULE = 'AGNI-SEC-002';

function findingsFor(result: { findings: { ruleId: string }[] }): { ruleId: string }[] {
  return result.findings.filter((f) => f.ruleId === RULE);
}

describe('exposed-credentials rule', () => {
  it('flags a default login pair written on a landing page', async () => {
    const project = makeTempProject({
      'public/index.html': '<p>Demo login: admin / admin123</p>\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(findingsFor(result).length).toBeGreaterThan(0);
    } finally {
      project.cleanup();
    }
  });

  it('flags a password written in a README', async () => {
    const project = makeTempProject({
      'README.md': '## Login\n\nusername: admin\npassword: admin123\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(findingsFor(result).length).toBeGreaterThan(0);
    } finally {
      project.cleanup();
    }
  });

  it('flags a password in JSX text', async () => {
    const project = makeTempProject({
      'src/app/page.tsx': 'export default function Page() {\n  return <p>Login: admin / admin123</p>;\n}\n',
    });
    try {
      const result = await scanProject(project.dir);
      expect(findingsFor(result).length).toBeGreaterThan(0);
    } finally {
      project.cleanup();
    }
  });

  it('does not flag a normal password input field', async () => {
    const project = makeTempProject({
      'src/login.tsx': [
        '<form>',
        '  <label htmlFor="password">Password</label>',
        '  <input id="password" name="password" type="password" placeholder="Your password" />',
        '</form>',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(findingsFor(result).length).toBe(0);
    } finally {
      project.cleanup();
    }
  });

  it('does not flag placeholders or env lookups', async () => {
    const project = makeTempProject({
      'README.md': ['password: <your-password>', 'password: process.env.PASSWORD', 'password: ****'].join(
        '\n',
      ),
    });
    try {
      const result = await scanProject(project.dir);
      expect(findingsFor(result).length).toBe(0);
    } finally {
      project.cleanup();
    }
  });

  it('does not flag a placeholder env assignment in the docs', async () => {
    const project = makeTempProject({
      'MATCHING_SETUP.md': [
        'Apply the migration using a PostgreSQL account:',
        '',
        '```powershell',
        '$env:PGPASSWORD = "your-database-password"',
        'psql "$env:MATCHING_DATABASE_URL" -f migration.sql',
        '```',
      ].join('\n'),
    });
    try {
      const result = await scanProject(project.dir);
      expect(findingsFor(result).length).toBe(0);
    } finally {
      project.cleanup();
    }
  });

  it('shows a credential in a test file at low severity', async () => {
    const project = makeTempProject({
      'tests/login.test.js': "const body = { username: 'admin@x.com', password: 'admin123' };\n",
    });
    try {
      const result = await scanProject(project.dir);
      const finding = result.findings.find((f) => f.ruleId === RULE);
      expect(finding?.severity).toBe('low');
    } finally {
      project.cleanup();
    }
  });

  it('keeps the full severity for a credential on a page', async () => {
    const project = makeTempProject({
      'public/index.html': '<p>Demo login: admin / admin123</p>\n',
    });
    try {
      const result = await scanProject(project.dir);
      const finding = result.findings.find((f) => f.ruleId === RULE);
      expect(finding?.severity).toBe('high');
    } finally {
      project.cleanup();
    }
  });
});
