import { crossUserListRead, crossUserRead } from './recipes-cross-user';
import { invalidTokenRead, noLoginRead } from './recipes-auth';
import { login, loginSteps } from './session';
import type { AttackConfig, RecipeResult, RecipeRun, RequestFn } from './types';

/** Log in both users, then run every read-only recipe for every resource. */
export async function runRecipes(config: AttackConfig, client: RequestFn): Promise<RecipeRun> {
  const sessionResult = await login(config, client);
  if (typeof sessionResult === 'string') return { results: [], error: sessionResult };

  const secrets = config.users.map((user) => user.password);
  for (const session of sessionResult.sessions) secrets.push(session.token);
  const loginParts = loginSteps(sessionResult.exchanges, secrets);

  const results: RecipeResult[] = [];
  let counter = 1;
  for (const resource of config.resources) {
    results.push(await crossUserRead(config, client, resource, sessionResult.sessions, secrets, `trace-${counter++}`, loginParts));
    results.push(await crossUserListRead(config, client, resource, sessionResult.sessions, secrets, `trace-${counter++}`, loginParts));
    results.push(await noLoginRead(config, client, resource, sessionResult.sessions, secrets, `trace-${counter++}`, loginParts));
    results.push(await invalidTokenRead(config, client, resource, sessionResult.sessions, secrets, `trace-${counter++}`, loginParts));
  }
  return { results };
}
