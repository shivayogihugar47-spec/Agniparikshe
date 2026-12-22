import { corsMessage, skippedResult } from './messages';
import { authHeaders, tryRequest, type Session } from './session';
import { makeStep, toTrace, type StepParts } from './trace';
import type { AttackConfig, RecipeResult, RequestFn } from './types';

const CORS_RULE = 'AGNI-CONF-001';
/** An origin the app should never trust. */
const HOSTILE_ORIGIN = 'https://evil.agniparikshe.example';

function headerValue(headers: Record<string, string>, name: string): string {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : '';
}

/**
 * Ask for a record from a hostile website origin and read the CORS headers back.
 * An app that reflects the caller's origin — or answers "*" while also allowing
 * credentials — lets any website read the response as the signed-in user.
 * This is an app-wide check, so it is attributed to the config name.
 */
export async function corsProbe(
  config: AttackConfig,
  client: RequestFn,
  sessions: Session[],
  secrets: string[],
  traceId: string,
  initial: StepParts[],
): Promise<RecipeResult> {
  const parts: StepParts[] = [...initial];
  const victim = sessions[0];
  let exploitSucceeded = false;
  let message = '';
  let attempts = 0;

  for (const resource of config.resources) {
    const id = resource.ownedIds[victim.name]?.[0] ?? Object.values(resource.ownedIds)[0]?.[0];
    const path = id ? resource.path.replace('{id}', id) : resource.path.replace('/{id}', '');
    const headers = { Origin: HOSTILE_ORIGIN, ...authHeaders(config, victim.token) };
    const response = await tryRequest(client, { method: 'GET', path, headers });
    if (!response) continue;
    parts.push(
      makeStep(
        {
          description: `A hostile website ("${HOSTILE_ORIGIN}") asks for the ${resource.name} data`,
          method: 'GET',
          path,
          headers,
          response,
        },
        secrets,
      ),
    );
    attempts++;
    const allowOrigin = headerValue(response.headers, 'access-control-allow-origin');
    const allowCredentials =
      headerValue(response.headers, 'access-control-allow-credentials').toLowerCase() === 'true';
    const reflected = allowOrigin === HOSTILE_ORIGIN || (allowOrigin === '*' && allowCredentials);
    message = corsMessage(resource.name, allowOrigin, allowCredentials, reflected);
    if (reflected) {
      exploitSucceeded = true;
      break;
    }
  }

  if (attempts === 0) {
    return skippedResult(
      'cors-probe',
      { name: config.name, path: config.login.path, ownedIds: {} },
      [CORS_RULE],
      'The app could not be reached for the origin check, so this check was skipped.',
      traceId,
      parts,
    );
  }
  return {
    recipe: 'cors-probe',
    // An app-wide result: the name is deliberately not a resource name, so the
    // proof is applied to every related finding inside the app.
    resourceName: `${config.name} (origin check)`,
    resourcePath: config.login.path,
    ruleIds: [CORS_RULE],
    exploitSucceeded,
    trace: toTrace(traceId, parts, exploitSucceeded, message),
  };
}
