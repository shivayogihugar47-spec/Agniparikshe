export { validateConfig } from './config';
export type { ConfigResult } from './config';
export { runAttack } from './run';
export type { RunAttackOptions, AttackOutcome } from './run';
export { runRecipes } from './recipes';
export {
  discoverAndRun,
  findCreateRouteForResource,
  findLoginRoute,
  findSignupRoute,
  inferResourceFromFinding,
} from './discovery';
export type { DiscoverOutcome, DiscoveryRoutes } from './discovery';
export { runDiscovery } from './run-discovery';
export type { DiscoveryRunResult, RunDiscoveryOptions } from './run-discovery';
export type { AttackFinding, DiscoveryContext, InferredResource, LoginInfo, SignupInfo } from './discovery-scan';
export { buildImmunizeBundle } from './immunize';
export type { ImmunizeBundle } from './immunize';
export { isLeak, bodyHasValue, bodyHasSqlError } from './checker';
export type { LeakInput, LeakResult } from './checker';
export { maskBody, maskHeaders, maskSecret, truncateBody } from './mask';
export type {
  AttackAuth,
  AttackConfig,
  AttackLogin,
  AttackResource,
  AttackTrace,
  AttackUser,
  RecipeId,
  RecipeResult,
  RecipeRun,
  RequestFn,
  TraceStep,
} from './types';
