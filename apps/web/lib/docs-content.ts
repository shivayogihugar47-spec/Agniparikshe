export interface DocNavItem {
  readonly slug: string;
  readonly href: string;
  readonly title: string;
  readonly intro: string;
}

export const DOCS_NAV: readonly DocNavItem[] = [
  {
    slug: 'overview',
    href: '/docs',
    title: 'Overview',
    intro: 'What Agniparikshe does, what screens exist today, and what is planned next.',
  },
  {
    slug: 'getting-started',
    href: '/docs/getting-started',
    title: 'Getting started',
    intro: 'The five-step workflow from connecting a repository to opening a fix pull request.',
  },
  {
    slug: 'how-findings-are-proven',
    href: '/docs/how-findings-are-proven',
    title: 'How findings are proven',
    intro: 'How Agniparikshe separates pattern detection from verified sandbox exploit proof.',
  },
  {
    slug: 'severity-and-scoring',
    href: '/docs/severity-and-scoring',
    title: 'Severity and scoring',
    intro: 'How impact, exploitability, and verification status determine severity and the 0 to 100 score.',
  },
  {
    slug: 'supported-stack',
    href: '/docs/supported-stack',
    title: 'Supported stack',
    intro: 'First-release frameworks, security checks, and areas outside current coverage.',
  },
  {
    slug: 'responsible-use',
    href: '/docs/responsible-use',
    title: 'Responsible use',
    intro: 'Rules for testing only your own repositories inside an isolated sandbox copy.',
  },
];

export function getDocPagination(slug: string): {
  current: DocNavItem;
  prev: DocNavItem | null;
  next: DocNavItem | null;
} {
  const index = DOCS_NAV.findIndex((item) => item.slug === slug);
  const safeIndex = index === -1 ? 0 : index;
  return {
    current: DOCS_NAV[safeIndex],
    prev: safeIndex > 0 ? DOCS_NAV[safeIndex - 1] : null,
    next: safeIndex < DOCS_NAV.length - 1 ? DOCS_NAV[safeIndex + 1] : null,
  };
}

export const OVERVIEW_LOOP = [
  { name: 'Scan', detail: 'Reads your repository to locate potential security weaknesses.' },
  { name: 'Exploit', detail: 'Runs controlled attacks against an isolated sandbox copy to prove which flaws work.' },
  { name: 'Fix', detail: 'Prepares targeted code patches and opens a pull request.' },
  { name: 'Verify', detail: 'Replays the same attack against the patched code to prove the flaw is closed.' },
  { name: 'Immunize', detail: 'Provides a safer prompt, project rules file, and regression test so AI tools do not repeat the flaw.' },
  { name: 'Report', detail: 'Summarizes the score, verified proofs, and plain-language remediation steps.' },
] as const;

export const OVERVIEW_AVAILABILITY = [
  { item: 'Sign-in screen (sample browser session)', status: 'Available now' as const },
  { item: 'Start-scan form and repository history screens', status: 'Available now' as const },
  { item: 'Scan report, finding detail drawer, and attack replay views', status: 'Available now' as const },
  { item: 'Automated codebase scanner and security rules', status: 'Planned' as const },
  { item: 'Isolated Docker sandbox attack runner', status: 'Planned' as const },
  { item: 'Automated fix pull requests', status: 'Planned' as const },
  { item: 'VS Code extension and GitHub App', status: 'Planned' as const },
] as const;

export const GETTING_STARTED_STEPS = [
  {
    step: 1,
    title: 'Sign in with GitHub',
    detail: 'Connect your GitHub account to access your repositories.',
    screenStatus: 'Available' as const,
    screenNote: 'Sign-in screen',
    backendStatus: 'Planned' as const,
    backendNote: 'Real GitHub sign-in',
  },
  {
    step: 2,
    title: 'Add a repository URL and confirm ownership',
    detail: 'Paste your GitHub repository link and confirm you own it or have permission to test it.',
    screenStatus: 'Available' as const,
    screenNote: 'Start-scan form',
    backendStatus: 'Planned' as const,
    backendNote: 'Repository permission verification',
  },
  {
    step: 3,
    title: 'Wait while the scan runs',
    detail: 'Track progress across queued, scanning, sandbox build, attacking, fixing, and verifying stages.',
    screenStatus: 'Available' as const,
    screenNote: 'Scan progress view',
    backendStatus: 'Planned' as const,
    backendNote: 'Real scanning and sandbox execution',
  },
  {
    step: 4,
    title: 'Review each finding with its proof and fix',
    detail: 'Open any finding to inspect plain-language explanations, attack steps, proposed diff, and verification status.',
    screenStatus: 'Available' as const,
    screenNote: 'Report and finding views',
    backendStatus: null,
    backendNote: null,
  },
  {
    step: 5,
    title: 'Open the fix pull request',
    detail: 'Create a pull request with verified patches, rules files, and regression tests.',
    screenStatus: null,
    screenNote: null,
    backendStatus: 'Planned' as const,
    backendNote: 'Real fix pull requests',
  },
] as const;
