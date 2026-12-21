import { describe, expect, it } from 'vitest';
import { SandboxError } from './errors';
import { validateSandboxRequest } from './probe';

describe('validateSandboxRequest', () => {
  it('accepts a normal request', () => {
    expect(() => validateSandboxRequest({ method: 'GET', path: '/health' })).not.toThrow();
  });

  it.each(['http://evil.com', '//evil.com', '/a\\b', 'foo'])('rejects path %j', (path) => {
    expect(() => validateSandboxRequest({ method: 'GET', path })).toThrow(SandboxError);
  });

  it('rejects a disallowed method', () => {
    expect(() => validateSandboxRequest({ method: 'TRACE', path: '/ok' })).toThrow(SandboxError);
  });
});
