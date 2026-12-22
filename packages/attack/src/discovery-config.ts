// server-only code
// Builds the one-off attack config that discovery hands to the existing recipes.
// It only ever lives in memory: nothing here writes to disk.
import type { LoggedIn } from './discovery-accounts';
import type { InferredResource, LoginInfo } from './discovery-scan';
import type { AttackConfig, AttackUser } from './types';

/** The two fake users discovery has already created and logged in. */
export interface DiscoveredAccounts {
  usernames: [string, string];
  passwords: [string, string];
}

/**
 * Assemble a config with the same shape validateConfig returns, using the two
 * discovered users, the discovered login route and the single resource.
 * `writeFields` are the body fields the create route reads, reused by the
 * write recipes.
 */
export function buildConfig(
  resource: InferredResource,
  accounts: DiscoveredAccounts,
  first: LoggedIn,
  login: LoginInfo,
  firstId: string,
  secondId: string,
  writeFields?: string[],
): AttackConfig {
  const users: [AttackUser, AttackUser] = [
    { name: 'auto1', username: accounts.usernames[0], password: accounts.passwords[0] },
    { name: 'auto2', username: accounts.usernames[1], password: accounts.passwords[1] },
  ];
  const fields = writeFields && writeFields.length > 0 ? writeFields : undefined;
  return {
    version: 1,
    name: resource.name,
    port: 3000,
    healthPath: '/',
    users,
    login: {
      path: login.path,
      usernameField: first.field,
      passwordField: login.passwordField,
      tokenField: login.tokenField,
    },
    auth: { header: 'Authorization', scheme: 'Bearer' },
    resources: [
      {
        name: resource.name,
        path: resource.path,
        ownedIds: { auto1: [firstId], auto2: [secondId] },
        ...(fields ? { writeFields: fields } : {}),
      },
    ],
  };
}
