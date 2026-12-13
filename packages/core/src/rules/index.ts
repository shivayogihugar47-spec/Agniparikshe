import type { Rule } from '../rule';
import { exposedSecretRule } from './exposed-secret';
import { weakPasswordRule } from './weak-password-handling';
import { sqlInjectionRule } from './sql-injection';
import { missingAuthRule } from './missing-auth';

/** All rules the v0.1 static scanner runs. */
export const rules: Rule[] = [
  exposedSecretRule,
  weakPasswordRule,
  sqlInjectionRule,
  missingAuthRule,
];
