import { describe, expect, it } from 'vitest';
import { generateDockerfile } from './dockerfile';

describe('generateDockerfile', () => {
  it('uses npm ci when a lockfile exists', () => {
    const text = generateDockerfile({
      command: ['npm', 'start'],
      usesNpm: true,
      hasLockfile: true,
      port: 3000,
    });
    expect(text).toContain('FROM node:22-alpine');
    expect(text).toContain('RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund');
    expect(text).toContain('USER node');
    expect(text).toContain('EXPOSE 3000');
    expect(text).toContain('CMD ["npm","start"]');
  });

  it('uses npm install when there is no lockfile', () => {
    const text = generateDockerfile({
      command: ['node', 'server.js'],
      usesNpm: false,
      hasLockfile: false,
      port: 8080,
    });
    expect(text).toContain('RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund');
    expect(text).not.toContain('npm ci');
    expect(text).toContain('EXPOSE 8080');
    expect(text).toContain('CMD ["node","server.js"]');
  });
});
