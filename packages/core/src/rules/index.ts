import type { Rule } from '../rule';
import { exposedSecretRule } from './exposed-secret';
import { weakPasswordRule } from './weak-password-handling';
import { sqlInjectionRule } from './sql-injection';
import { missingAuthRule } from './missing-auth';
import { nextjsAuthRule } from './nextjs-auth';
import { recordOwnershipRule } from './record-ownership';
import { supabaseRlsRule } from './supabase-rls';
import { packageExistsRule } from './package-exists';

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

/** All rules the static scanner runs. */
export const rules: Rule[] = [...v01Rules, ...v02Rules];
