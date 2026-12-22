import { crossUserListRead, crossUserRead } from './recipes-cross-user';
import { invalidTokenRead, noLoginRead } from './recipes-auth';
import { corsProbe } from './recipes-cors';
import { crossUserUpdate, defaultCredentialsLogin, massAssignmentProbe, sqlInjectionProbe } from './recipes-write';
import { login, loginSteps } from './session';
import type { AttackConfig, RecipeResult, RecipeRun, RequestFn } from './types';

/**
 * Log in both users, then run every recipe. The read recipes run per resource;
 * the write and injection recipes need a resource as well, and the default
 * credentials check runs once for the whole app.
 */
export async function runRecipes(config: AttackConfig, client: RequestFn): Promise<RecipeRun> {
  const sessionResult = await login(config, client);
  if (typeof sessionResult === 'string') return { results: [], error: sessionResult };

  const secrets = config.users.map((user) => user.password);
  for (const session of sessionResult.sessions) secrets.push(session.token);
  const loginParts = loginSteps(sessionResult.exchanges, secrets);

  const results: RecipeResult[] = [];
  let counter = 1;
  const nextId = (): string => `trace-${counter++}`;
  for (const resource of config.resources) {
    results.push(await crossUserRead(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
    results.push(await crossUserListRead(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
    results.push(await noLoginRead(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
    results.push(await invalidTokenRead(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
    results.push(await crossUserUpdate(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
    results.push(await massAssignmentProbe(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
    results.push(await sqlInjectionProbe(config, client, resource, sessionResult.sessions, secrets, nextId(), loginParts));
  }
  results.push(await corsProbe(config, client, sessionResult.sessions, secrets, nextId(), loginParts));
  results.push(await defaultCredentialsLogin(config, client, secrets, nextId(), loginParts));
  return { results };
}
