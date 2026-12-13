import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScanResult } from '../scan';
import { scanWithRules } from '../scan';
import { makeTempProject } from '../test-utils';
import { packageExistsRule } from './package-exists';

const RULE = 'AGNI-PKG-001';
const FAKE = 'agni-fake-package-xyz-123';

async function scanWithRegistry(files: Record<string, string>): Promise<ScanResult> {
  const project = makeTempProject(files);
  try {
    return await scanWithRules(project.dir, [packageExistsRule], { checkRegistry: true });
  } finally {
    project.cleanup();
  }
}

function packageJson(deps: Record<string, string>): string {
  return `${JSON.stringify({ name: 'fixture', private: true, dependencies: deps }, null, 2)}\n`;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('package-exists rule', () => {
  it('flags a package the registry does not know (404)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404 })),
    );
    const result = await scanWithRegistry({ 'package.json': packageJson({ [FAKE]: '1.0.0' }) });
    expect(result.findings.some((f) => f.ruleId === RULE)).toBe(true);
  });

  it('does not flag a package that exists (200)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200 })),
    );
    const result = await scanWithRegistry({ 'package.json': packageJson({ react: '18.2.0' }) });
    expect(result.findings).toEqual([]);
  });

  it('does not flag on a 500 but records a warning', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500 })),
    );
    const result = await scanWithRegistry({ 'package.json': packageJson({ react: '18.2.0' }) });
    expect(result.findings).toEqual([]);
    expect(result.warnings.some((w) => w.includes('react'))).toBe(true);
  });

  it('does not flag on a timeout but records a warning', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('The operation was aborted');
      }),
    );
    const result = await scanWithRegistry({ 'package.json': packageJson({ react: '18.2.0' }) });
    expect(result.findings).toEqual([]);
    expect(result.warnings.some((w) => w.includes('react'))).toBe(true);
  });

  it('skips @types packages without any network request', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await scanWithRegistry({
      'package.json': packageJson({ '@types/node': '20.11.0' }),
    });
    expect(result.findings).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does nothing when checkRegistry is off (the default)', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const project = makeTempProject({ 'package.json': packageJson({ [FAKE]: '1.0.0' }) });
    try {
      const result = await scanWithRules(project.dir, [packageExistsRule]);
      expect(result.findings).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      project.cleanup();
    }
  });
});
