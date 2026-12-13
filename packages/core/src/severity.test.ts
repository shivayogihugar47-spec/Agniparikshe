import { describe, expect, it } from 'vitest';
import { calculateScore, countBySeverity, lowerOneLevel, severityFromScore } from './severity';
import type { Finding } from './types';

function makeFinding(severity: Finding['severity'], status: Finding['status']): Finding {
  return {
    id: 'id',
    scanId: 'scan',
    ruleId: 'rule',
    title: 'title',
    severity,
    status,
    cwe: 'CWE-1',
    owasp: 'A01',
    filePath: 'a.js',
    startLine: 1,
    endLine: 1,
    explanation: 'e',
    whyDangerous: 'w',
    evidenceSnippet: 'x',
  };
}

describe('severityFromScore', () => {
  it('maps the documented example sums', () => {
    expect(severityFromScore(4 + 3)).toBe('critical');
    expect(severityFromScore(3 + 2)).toBe('high');
    expect(severityFromScore(3 + 1)).toBe('medium');
    expect(severityFromScore(2 + 1)).toBe('low');
  });

  it('maps boundary values', () => {
    expect(severityFromScore(7)).toBe('critical');
    expect(severityFromScore(6)).toBe('high');
    expect(severityFromScore(5)).toBe('high');
    expect(severityFromScore(4)).toBe('medium');
    expect(severityFromScore(3)).toBe('low');
  });
});

describe('lowerOneLevel', () => {
  it('drops exactly one level and keeps low as low', () => {
    expect(lowerOneLevel('critical')).toBe('high');
    expect(lowerOneLevel('high')).toBe('medium');
    expect(lowerOneLevel('medium')).toBe('low');
    expect(lowerOneLevel('low')).toBe('low');
  });
});

describe('calculateScore', () => {
  it('counts a candidate at 40% (one critical candidate = 90)', () => {
    expect(calculateScore([makeFinding('critical', 'candidate')])).toBe(90);
  });

  it('counts a confirmed finding fully', () => {
    expect(calculateScore([makeFinding('critical', 'confirmed')])).toBe(75);
    expect(calculateScore([makeFinding('high', 'confirmed')])).toBe(85);
  });

  it('ignores "ignored" and "fix_verified" findings', () => {
    expect(calculateScore([makeFinding('critical', 'ignored')])).toBe(100);
    expect(calculateScore([makeFinding('critical', 'fix_verified')])).toBe(100);
  });

  it('never goes below zero', () => {
    const many = Array.from({ length: 10 }, () => makeFinding('critical', 'confirmed'));
    expect(calculateScore(many)).toBe(0);
  });
});

describe('countBySeverity', () => {
  it('counts findings per severity', () => {
    const counts = countBySeverity([
      makeFinding('high', 'candidate'),
      makeFinding('high', 'confirmed'),
      makeFinding('low', 'candidate'),
    ]);
    expect(counts).toEqual({ critical: 0, high: 2, medium: 0, low: 1 });
  });
});
