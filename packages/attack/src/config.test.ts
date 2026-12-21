import { describe, expect, it } from 'vitest';
import { validateConfig } from './config';

const valid = {
  version: 1,
  name: 'orders-api',
  port: 3000,
  healthPath: '/health',
  users: [
    { name: 'alice', username: 'alice', password: 'FAKE-alice-pass-0000' },
    { name: 'bob', username: 'bob', password: 'FAKE-bob-pass-0000' },
  ],
  login: { path: '/login' },
  auth: { header: 'Authorization', scheme: 'Bearer' },
  resources: [
    {
      name: 'order',
      path: '/orders/{id}',
      ownedIds: { alice: ['101'], bob: ['102'] },
      sensitiveFields: ['item', 'address'],
    },
  ],
};

const resource = valid.resources[0];

describe('validateConfig', () => {
  it('accepts a complete valid config and fills the defaults', () => {
    const result = validateConfig(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.healthPath).toBe('/health');
      expect(result.config.port).toBe(3000);
      expect(result.config.resources[0].ownedIds.bob).toEqual(['102']);
    }
  });

  it('fills default port and healthPath when they are missing', () => {
    const result = validateConfig({ ...valid, port: undefined, healthPath: undefined });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.port).toBe(3000);
      expect(result.config.healthPath).toBe('/');
    }
  });

  it.each([
    ['a wrong version', { ...valid, version: 2 }],
    [
      'three users',
      { ...valid, users: [...valid.users, { name: 'carol', username: 'carol', password: 'FAKE-carol-pass-0000' }] },
    ],
    ['duplicate user names', { ...valid, users: [valid.users[0], { ...valid.users[1], name: 'alice' }] }],
    ['a resource path without {id}', { ...valid, resources: [{ ...resource, path: '/orders' }] }],
    ['a path starting with //', { ...valid, resources: [{ ...resource, path: '//evil.com/{id}' }] }],
    ['a path containing ://', { ...valid, resources: [{ ...resource, path: '/a://b/{id}' }] }],
    ['an id with a slash', { ...valid, resources: [{ ...resource, ownedIds: { alice: ['10/1'], bob: ['102'] } }] }],
    ['an unknown top-level key', { ...valid, extra: 1 }],
    ['an unknown resource key', { ...valid, resources: [{ ...resource, colour: 'red' }] }],
    ['too many resources', { ...valid, resources: Array.from({ length: 11 }, () => structuredClone(resource)) }],
  ])('rejects %s', (_label, input) => {
    const result = validateConfig(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
  });

  it('rejects a non-object', () => {
    expect(validateConfig('nope').ok).toBe(false);
  });
});
