import { describe, expect, it } from 'vitest';
import { assertSafeName, nameFor, newId } from './names';

describe('assertSafeName', () => {
  it('accepts a generated name', () => {
    expect(() => assertSafeName('agni-app-1a2b3c4d')).not.toThrow();
  });

  it.each(['agni-app-1;rm', '../x', 'AGNI-app-1a2b3c4d', ''])('rejects %j', (bad) => {
    expect(() => assertSafeName(bad)).toThrow();
  });
});

describe('newId and nameFor', () => {
  it('newId returns 8 hex characters', () => {
    expect(newId()).toMatch(/^[0-9a-f]{8}$/);
  });

  it('nameFor builds a valid name for each kind', () => {
    expect(nameFor('app', 'deadbeef')).toBe('agni-app-deadbeef');
    expect(nameFor('img', 'deadbeef')).toBe('agni-img-deadbeef');
  });
});
