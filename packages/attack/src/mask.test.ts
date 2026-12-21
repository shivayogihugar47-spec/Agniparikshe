import { describe, expect, it } from 'vitest';
import { maskBody, maskHeaders, maskSecret, truncateBody } from './mask';

describe('maskSecret', () => {
  it('keeps the first four characters', () => {
    expect(maskSecret('FAKE-alice-pass-0000')).toBe('FAKE***');
  });

  it('hides short values completely', () => {
    expect(maskSecret('abc')).toBe('***');
  });
});

describe('maskHeaders', () => {
  it('keeps the auth scheme but hides the token', () => {
    expect(maskHeaders({ authorization: 'Bearer tok-alice-1234' })).toEqual({ authorization: 'Bearer tok-***' });
  });

  it('leaves ordinary headers untouched', () => {
    expect(maskHeaders({ 'content-type': 'application/json' })).toEqual({ 'content-type': 'application/json' });
  });
});

describe('maskBody', () => {
  it('masks a JSON key named token', () => {
    const masked = maskBody(JSON.stringify({ token: 'abc123', name: 'alice' }));
    expect(masked).toBe(JSON.stringify({ token: 'abc1***', name: 'alice' }));
  });

  it('masks a known token string anywhere in the text', () => {
    expect(maskBody('hello SUPERSECRET world', ['SUPERSECRET'])).toBe('hello SUPE*** world');
  });

  it('passes undefined through', () => {
    expect(maskBody(undefined)).toBeUndefined();
  });
});

describe('truncateBody', () => {
  it('marks a truncated body', () => {
    const result = truncateBody('a'.repeat(2500));
    expect(result.endsWith('(truncated)')).toBe(true);
    expect(result.length).toBeLessThan(2500);
  });

  it('keeps a short body unchanged', () => {
    expect(truncateBody('short')).toBe('short');
  });
});
