import { describe, expect, it } from 'vitest';
import { isLeak } from './checker';

const ownerOrder = JSON.stringify({ id: 101, userId: 1, item: "Alice's laptop", address: '1 Alice Street' });

describe('isLeak', () => {
  it('flags a leak when a sensitive field has the same value as the owner', () => {
    const result = isLeak({
      baselineStatus: 200,
      baselineBody: ownerOrder,
      attackStatus: 200,
      attackBody: ownerOrder,
      sensitiveFields: ['item', 'address'],
    });
    expect(result.leaked).toBe(true);
    expect(result.fields).toEqual(['item', 'address']);
  });

  it('does not flag a leak when the values differ', () => {
    const otherOrder = JSON.stringify({ id: 102, userId: 2, item: "Bob's phone", address: '2 Bob Road' });
    const result = isLeak({
      baselineStatus: 200,
      baselineBody: ownerOrder,
      attackStatus: 200,
      attackBody: otherOrder,
      sensitiveFields: ['item', 'address'],
    });
    expect(result.leaked).toBe(false);
    expect(result.fields).toEqual([]);
  });

  it('reports a plain reason when the app refuses the request', () => {
    const result = isLeak({
      baselineStatus: 200,
      baselineBody: ownerOrder,
      attackStatus: 403,
      attackBody: JSON.stringify({ error: 'Not allowed' }),
      sensitiveFields: ['item'],
    });
    expect(result.leaked).toBe(false);
    expect(result.reason).toBe('The app refused the request (HTTP 403).');
  });

  it('does not flag an empty owner response', () => {
    const result = isLeak({ baselineStatus: 200, baselineBody: '', attackStatus: 200, attackBody: '' });
    expect(result.leaked).toBe(false);
    expect(result.reason).toBe('The owner response was empty.');
  });

  it('flags a whole-body match when no sensitive fields are given', () => {
    const result = isLeak({ baselineStatus: 200, baselineBody: ownerOrder, attackStatus: 200, attackBody: ownerOrder });
    expect(result.leaked).toBe(true);
  });

  it('does not flag when the whole body differs and no fields are given', () => {
    const result = isLeak({
      baselineStatus: 200,
      baselineBody: ownerOrder,
      attackStatus: 200,
      attackBody: JSON.stringify({ error: 'nothing here' }),
    });
    expect(result.leaked).toBe(false);
  });
});
