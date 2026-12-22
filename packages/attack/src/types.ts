import type { SandboxRequest, SandboxResponse } from '@agniparikshe/sandbox';

// TraceStep and AttackTrace below are copied from packages/ui/src/types.ts.
// keep in sync with packages/ui/src/types.ts
export interface TraceStep {
  index: number;
  description: string;
  request: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string;
  };
  response: {
    status: number;
    headers: Record<string, string>;
    body?: string;
  };
}

export interface AttackTrace {
  id: string;
  findingId: string;
  steps: TraceStep[];
  exploitSucceeded: boolean;
  checkerMessage: string;
  createdAt: string;
}

/** A fake test user the app seeds itself (never a real account). */
export interface AttackUser {
  name: string;
  username: string;
  password: string;
}

export interface AttackLogin {
  path: string;
  usernameField?: string;
  passwordField?: string;
  tokenField?: string;
}

export interface AttackAuth {
  header?: string;
  scheme?: string;
}

export interface AttackResource {
  name: string;
  path: string;
  ownedIds: Record<string, string[]>;
  sensitiveFields?: string[];
  /** Body fields the app accepts when a record is created or changed. */
  writeFields?: string[];
  sourceHints?: string[];
}

/** The full shape of an agniparikshe.attack.json file. */
export interface AttackConfig {
  version: 1;
  name: string;
  port?: number;
  healthPath?: string;
  users: [AttackUser, AttackUser];
  login: AttackLogin;
  auth?: AttackAuth;
  resources: AttackResource[];
}

export type RecipeId =
  | 'cross-user-read'
  | 'cross-user-list-read'
  | 'no-login-read'
  | 'invalid-token-read'
  | 'cross-user-update'
  | 'mass-assignment-probe'
  | 'sql-injection-probe'
  | 'cors-probe'
  | 'default-credentials-login';

/** Result of running one recipe against one resource. */
export interface RecipeResult {
  recipe: RecipeId;
  resourceName: string;
  resourcePath: string;
  ruleIds: string[];
  exploitSucceeded: boolean;
  skipped?: string;
  trace: AttackTrace;
}

/** Outcome of running every recipe for one config (before the sandbox is gone). */
export interface RecipeRun {
  results: RecipeResult[];
  error?: string;
}

/** Anything with the sandbox's request method (the Sandbox interface fits). */
export interface RequestFn {
  request(req: SandboxRequest): Promise<SandboxResponse>;
}
