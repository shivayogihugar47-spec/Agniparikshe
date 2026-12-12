export const EVIDENCE_LEVELS = [
  {
    level: 'Detection',
    how: 'A rule matches a known weakness pattern and tags it with a CWE ID and OWASP category.',
    outcomes: 'Candidate',
  },
  {
    level: 'Proof',
    how: 'Your app runs in an isolated Docker sandbox with fake users and fake data. An attack agent tries the attack, and a plain-code checker (not the AI) decides if it worked.',
    outcomes: 'Confirmed or Unconfirmed',
  },
  {
    level: 'Fix check',
    how: 'The exact same attack is replayed against the patched code inside the sandbox.',
    outcomes: 'Fix Verified or Fix Failed',
  },
] as const;

export const FINDING_STATUSES = [
  { status: 'Confirmed', detail: 'The plain-code checker observed the attack succeed in the sandbox.' },
  { status: 'Unconfirmed', detail: 'The rule flagged a potential flaw, or the app could not start in the sandbox, so exploitability is not proven.' },
  { status: 'Fix Verified', detail: 'The fix was applied and re-running the same attack failed to exploit the app.' },
  { status: 'Fix Failed', detail: 'The attack still succeeded after the patch, so the fix needs review.' },
] as const;

export const SEVERITY_EXAMPLES = [
  { flaw: 'Exposed database key', formula: '4 + 3 = 7', severity: 'Critical' },
  { flaw: 'Open database table', formula: '4 + 3 = 7', severity: 'Critical' },
  { flaw: 'SQL injection on login', formula: '4 + 3 = 7', severity: 'Critical' },
  { flaw: "User reads another user's orders", formula: '3 + 2 = 5', severity: 'High' },
  { flaw: 'Plaintext passwords stored', formula: '3 + 1 = 4', severity: 'Medium' },
  { flaw: 'Fake package name', formula: '2 + 1 = 3', severity: 'Low' },
] as const;

export const SUPPORTED_FLAWS = [
  { cwe: 'CWE-306', name: 'Missing login check', summary: 'Endpoints that return or change protected data without verifying an active session.' },
  { cwe: 'CWE-639', name: "Reading another user's data", summary: 'Insecure direct object references where a logged-in user accesses another user record.' },
  { cwe: 'CWE-798', name: 'Exposed secret', summary: 'Hardcoded API keys, database URLs, or credentials committed into source files.' },
  { cwe: 'CWE-89', name: 'SQL injection', summary: 'Unsanitized user input concatenated directly into database queries.' },
  { cwe: 'CWE-284', name: 'Open database rules', summary: 'Missing row-level security or overly permissive Supabase access policies.' },
  { cwe: 'CWE-256 / CWE-328', name: 'Weak password handling', summary: 'Storing plaintext passwords or hashing them with weak, outdated algorithms.' },
] as const;

export const NOT_COVERED_YET = [
  'Languages and frameworks outside Node.js (Express) and Next.js with Supabase.',
  'Complex business-logic flaws beyond the six supported weakness types and hallucinated package checks.',
  'Network infrastructure, firewall, or cloud account configuration testing.',
] as const;

export const RESPONSIBLE_USE_RULES = [
  'Attacks run only on an isolated sandbox copy of your own code using fake users and fake data.',
  'Never run or aim Agniparikshe against a live production website or any system you do not own.',
  'You must confirm you own the repository or have explicit permission from its owner before starting a scan.',
  'Proof checks use read-only exploit attempts and do not delete data or overload servers.',
  'The temporary sandbox copy is deleted after the scan finishes, and no real secrets are used.',
] as const;
