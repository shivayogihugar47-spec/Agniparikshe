import { describe, expect, it } from 'vitest';
import { cvssBaseScore, cvssFor, deriveCvssVector, ratingFromScore } from './cvss';

describe('CVSS-style scoring', () => {
  it('builds a v3.1 vector from impact and exploitability', () => {
    expect(deriveCvssVector(4, 3)).toBe('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H');
    expect(deriveCvssVector(3, 2)).toBe('CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N');
    expect(deriveCvssVector(1, 1)).toBe('CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:U/C:L/I:N/A:N');
  });

  it('scores a full-impact, no-login flaw as critical', () => {
    expect(cvssBaseScore(4, 3)).toBe(10);
  });

  it('scores a signed-in targeted flaw as high', () => {
    expect(cvssBaseScore(3, 2)).toBe(7.1);
  });

  it('scores a minor conditional leak as low', () => {
    expect(cvssBaseScore(1, 1)).toBe(3.5);
  });

  it('never decreases when impact grows at a fixed exploitability', () => {
    for (const exploitability of [1, 2, 3] as const) {
      let previous = -1;
      for (const impact of [1, 2, 3, 4] as const) {
        const score = cvssBaseScore(impact, exploitability);
        expect(score).toBeGreaterThanOrEqual(previous);
        previous = score;
      }
    }
  });

  it('never decreases when exploitability grows at a fixed impact', () => {
    for (const impact of [1, 2, 3, 4] as const) {
      let previous = -1;
      for (const exploitability of [1, 2, 3] as const) {
        const score = cvssBaseScore(impact, exploitability);
        expect(score).toBeGreaterThanOrEqual(previous);
        previous = score;
      }
    }
  });

  it('maps scores to the v3.1 rating bands', () => {
    expect(ratingFromScore(0)).toBe('None');
    expect(ratingFromScore(3.9)).toBe('Low');
    expect(ratingFromScore(4)).toBe('Medium');
    expect(ratingFromScore(6.9)).toBe('Medium');
    expect(ratingFromScore(7)).toBe('High');
    expect(ratingFromScore(8.9)).toBe('High');
    expect(ratingFromScore(9)).toBe('Critical');
    expect(ratingFromScore(10)).toBe('Critical');
  });

  it('returns a consistent full result from cvssFor', () => {
    const result = cvssFor(4, 3);
    expect(result.baseScore).toBe(10);
    expect(result.rating).toBe('Critical');
    expect(result.vector).toContain('CVSS:3.1/');
  });
});
