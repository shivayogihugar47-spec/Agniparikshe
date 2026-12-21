export type RoadmapStatus = 'Built' | 'In progress' | 'Planned';

export interface RoadmapItem {
  readonly title: string;
  readonly description: string;
}

export interface RoadmapSection {
  readonly id: string;
  readonly heading: string;
  readonly status: RoadmapStatus;
  readonly items: readonly RoadmapItem[];
}

export const ROADMAP_UPDATED = 'Last updated: December 2026';

export const ROADMAP_INTRO =
  'An honest overview of what Agniparikshe can do today, what is actively being built, and what is planned next.';

export const ROADMAP_SECTIONS: readonly RoadmapSection[] = [
  {
    id: 'built',
    heading: 'Built',
    status: 'Built',
    items: [
      {
        title: 'Website screens',
        description:
          'Landing page, sign-in page, dashboard, scan report, finding details, score history, and documentation pages.',
      },
      {
        title: 'GitHub sign-in',
        description: 'Sign in with a GitHub account to start scans and view your own repositories.',
      },
      {
        title: 'Scan API',
        description: 'Clones public GitHub repositories and runs the static scanner on the server.',
      },
      {
        title: 'Static scanner with 8 rules',
        description:
          'Checks for exposed secrets, weak passwords, SQL injection, missing login checks, Next.js auth gaps, record ownership, Supabase row level security, and non-existent packages.',
      },
      {
        title: 'Scoring',
        description: 'Calculates a repository security score from the severity counts of each scan.',
      },
    ],
  },
  {
    id: 'in-progress',
    heading: 'In progress',
    status: 'In progress',
    items: [
      {
        title: 'Docker attack sandbox',
        description:
          'Runs a scanned app on an isolated network with fake users so potential flaws can be safely tested and proven.',
      },
    ],
  },
  {
    id: 'planned',
    heading: 'Planned',
    status: 'Planned',
    items: [
      {
        title: 'Attack runner',
        description:
          'Turns candidate findings into Confirmed findings by proving them inside the isolated sandbox.',
      },
      {
        title: 'Fix generation and fix pull requests',
        description: 'Prepares code fixes for confirmed findings and opens pull requests for review.',
      },
      {
        title: 'Safer prompt, rules file, and regression test generation',
        description:
          'Helps teams prevent the same issue from returning when using AI coding tools.',
      },
      {
        title: 'VS Code extension',
        description: 'Surface scan feedback and findings directly inside the editor.',
      },
      {
        title: 'GitHub App and pull request checks',
        description: 'Run security checks automatically on pull requests.',
      },
      {
        title: 'Evaluation experiment on AI-generated apps',
        description: 'Measure detection quality and false-alarm rates across real AI-built apps.',
      },
      {
        title: 'Support for more languages',
        description: 'Expand static analysis beyond the current TypeScript and JavaScript rules.',
      },
    ],
  },
] as const;
