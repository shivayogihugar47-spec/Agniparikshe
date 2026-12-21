import type { StartInfo } from './detect';

/**
 * Builds the Dockerfile used to run the app.
 *
 * Install scripts are disabled with `--ignore-scripts` on purpose: we never want a
 * dependency running arbitrary build code. The build step (not the running
 * container) is what pulls these packages from the network.
 */
export function generateDockerfile(info: StartInfo): string {
  const install = info.hasLockfile
    ? 'RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund'
    : 'RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund';

  return [
    'FROM node:22-alpine',
    'WORKDIR /app',
    'COPY package*.json ./',
    install,
    'COPY . .',
    'RUN chown -R node:node /app',
    'USER node',
    `EXPOSE ${info.port}`,
    `CMD ${JSON.stringify(info.command)}`,
    '',
  ].join('\n');
}
