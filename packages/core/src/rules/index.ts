import type { Rule } from '../rule';
import { exposedSecretRule } from './exposed-secret';
import { exposedCredentialsRule } from './exposed-credentials';
import { committedKeysRule, hardcodedJwtSecretRule } from './committed-keys';
import { weakPasswordRule } from './weak-password-handling';
import { plaintextPasswordRule } from './plaintext-password';
import { sqlInjectionRule } from './sql-injection';
import { noSqlInjectionRule } from './nosql-injection';
import { commandInjectionRule } from './command-injection';
import { xssRule } from './xss';
import { pathTraversalRule } from './path-traversal';
import { ssrfRule } from './ssrf';
import { openRedirectRule } from './open-redirect';
import { missingAuthRule } from './missing-auth';
import { nextjsAuthRule } from './nextjs-auth';
import { recordOwnershipRule } from './record-ownership';
import { adminCheckRule } from './admin-check';
import { massAssignmentRule } from './mass-assignment';
import { csrfRule } from './csrf';
import { supabaseRlsRule } from './supabase-rls';
import { packageExistsRule } from './package-exists';
import { vulnerableDepsRule } from './vulnerable-deps';
import { insecureRandomRule } from './insecure-random';
import { corsMisconfigRule } from './cors-misconfig';
import { debugExposureRule } from './debug-exposure';
import { secretLoggingRule } from './secret-logging';

/** The four rules from scanner v0.1 (Express-oriented). */
export const v01Rules: Rule[] = [
  exposedSecretRule,
  weakPasswordRule,
  sqlInjectionRule,
  missingAuthRule,
];

/** The four rules added in scanner v0.2 (Next.js and Supabase). */
export const v02Rules: Rule[] = [
  nextjsAuthRule,
  recordOwnershipRule,
  supabaseRlsRule,
  packageExistsRule,
];

/** The deeper content, injection, access-control and configuration rules added in v0.3. */
export const v03Rules: Rule[] = [
  // Secrets hidden in page text, docs, keys and signing code.
  exposedCredentialsRule,
  committedKeysRule,
  hardcodedJwtSecretRule,
  // Injection family.
  commandInjectionRule,
  noSqlInjectionRule,
  xssRule,
  pathTraversalRule,
  ssrfRule,
  openRedirectRule,
  // Authentication and access control.
  plaintextPasswordRule,
  massAssignmentRule,
  adminCheckRule,
  csrfRule,
  // Cryptography, configuration, logging and dependencies.
  insecureRandomRule,
  corsMisconfigRule,
  debugExposureRule,
  secretLoggingRule,
  vulnerableDepsRule,
];

/** All rules the static scanner runs. */
export const rules: Rule[] = [...v01Rules, ...v02Rules, ...v03Rules];
