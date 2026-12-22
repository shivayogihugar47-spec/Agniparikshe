// Builds a fix "kit" for every finding: a concrete, reviewable unified diff for
// the exact line that matched, plus the guardrails that stop an AI tool from
// writing the same flaw again (manual checklist, safer prompt, a rules file for
// Cursor/Copilot and a runnable regression test).
//
// Everything here is deterministic: there is no language model in this project,
// so each diff is a small template keyed on the rule that fired. Where a flaw
// cannot be fixed by rewriting one line (for example a missing auth check), the
// diff inserts a clear, commented guard next to the offending line instead of
// pretending to rewrite code it cannot see.

import { fixedVersionFor } from './rules/vulnerable-deps';

export interface RemediationInput {
  ruleId: string;
  title: string;
  filePath: string;
  startLine: number;
  endLine: number;
  evidenceSnippet: string;
  /** Full text of the offending file, used to rebuild the exact original line. */
  fileText: string;
  /**
   * The exact offending line, when the full file text is not available (for
   * example when a fix is generated on demand from an already-completed scan).
   */
  knownLine?: string;
}

export interface Remediation {
  diff: string;
  filesChanged: string[];
  userActions: string[];
  saferPrompt: string;
  rulesFile: { fileName: string; content: string };
  regressionTest: { fileName: string; content: string };
}

interface EditContext {
  hunk: string[];
  line: string;
  filePath: string;
  fileText: string;
  startLine: number;
}

interface Edit {
  /** Original lines to remove (empty means a pure insertion before the line). */
  remove: string[];
  /** Replacement lines to add. */
  add: string[];
  /** Diff against a different file (defaults to the offending file). */
  file?: string;
  /** Create the target file rather than edit it. */
  newFile?: boolean;
}

type EditFn = (ctx: EditContext) => Edit;

/** How the generated regression test checks the fix. */
interface Check {
  /** `absent` fails if the bad pattern is still there; `present` fails if the fix is missing. */
  mode: 'absent' | 'present';
  pattern: string;
}

interface Recipe {
  actions: string[];
  prompt: string;
  rules: string[];
  check: Check;
  edit: EditFn;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const SECRET_ARG_RE =
  /(password|passwd|pwd|passphrase|token|secret|api[_-]?key|authorization|credential|private[_-]?key|cookie)/i;

/** Turn a variable or property name into an UPPER_SNAKE environment variable. */
function envName(name: string): string {
  const cleaned = name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'SECRET').toUpperCase();
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** Build a one-hunk unified diff. */
function unify(filePath: string, startLine: number, remove: string[], add: string[], isNew = false): string {
  const from = isNew ? '/dev/null' : `a/${filePath}`;
  const oldStart = isNew ? 0 : startLine;
  const header = `@@ -${oldStart},${remove.length} +${startLine},${add.length} @@`;
  return [
    `--- ${from}`,
    `+++ b/${filePath}`,
    header,
    ...remove.map((line) => `-${line}`),
    ...add.map((line) => `+${line}`),
  ].join('\n');
}

function rulesContent(rules: string[]): string {
  return ['# Rules for AI coding tools', '', ...rules.map((rule, index) => `${index + 1}. ${rule}`)].join(
    '\n',
  );
}

function regressionTest(input: RemediationInput, check: Check): { fileName: string; content: string } {
  const base =
    (input.filePath.split('/').pop() ?? 'file')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .toLowerCase() || 'file';
  const fileName = `tests/${input.ruleId.toLowerCase()}-${base}-l${input.startLine}.test.mjs`;
  const assertion =
    check.mode === 'present'
      ? "  assert.ok(re.test(text), FILE + ' should now contain ' + GOLDEN);"
      : "  assert.ok(!re.test(text), FILE + ' still matches ' + GOLDEN);";
  const content = [
    "import test from 'node:test';",
    "import assert from 'node:assert';",
    "import { readFileSync } from 'node:fs';",
    '',
    `const FILE = ${JSON.stringify(input.filePath)};`,
    `const GOLDEN = ${JSON.stringify(check.pattern)};`,
    '',
    `test(${JSON.stringify(`${input.title} (${input.ruleId})`)}, () => {`,
    "  const text = readFileSync(new URL('../' + FILE, import.meta.url), 'utf8');",
    "  const re = new RegExp(GOLDEN, 'm');",
    assertion,
    '});',
    '',
  ].join('\n');
  return { fileName, content };
}

/** Insert one or more commented guard lines above the offending line. */
function guard(lines: string[]): Edit {
  return { remove: [], add: lines };
}

// ---------------------------------------------------------------------------
// Per-rule recipes (one entry per scanner rule)
// ---------------------------------------------------------------------------

const RECIPES: Record<string, Recipe> = {
  // --- Secrets -----------------------------------------------------------------
  'AGNI-SEC-001': {
    actions: [
      'Move the hardcoded value into an environment variable and read it with process.env.',
      'Add the variable to .env (never committed) and document it in .env.example.',
      'Rotate the exposed credential, because it was already in the repository history.',
    ],
    prompt:
      'Never hardcode secrets, API keys, tokens or passwords in source. Read them from environment variables and fail fast when they are missing.',
    rules: [
      'Never hardcode a secret, API key, token or password in source code.',
      'Read every secret from an environment variable (process.env), never a literal.',
      'Keep real values in .env (git-ignored) and document names in .env.example.',
      'Rotate any secret that has ever been committed.',
    ],
    check: {
      mode: 'absent',
      pattern: '(api[_-]?key|secret|token|password|passwd|pwd)\\s*[:=]\\s*[\'"][^\'"]{8,}[\'"]',
    },
    edit: (ctx) => {
      const base = ctx.filePath.split('/').pop() ?? '';
      if (/^\.env/.test(base)) {
        return { file: '.gitignore', remove: [], add: ['.env', '.env.local', '.env.*.local', '*.pem'] };
      }
      const assignment = ctx.line.match(/([A-Za-z_$][\w$]*)\s*[:=]\s*(['"`])([^'"`]+)\2/);
      if (assignment) {
        return {
          remove: [ctx.line],
          add: [ctx.line.replace(assignment[2] + assignment[3] + assignment[2], `process.env.${envName(assignment[1])}`)],
        };
      }
      return {
        remove: [ctx.line],
        add: ['// Move the hardcoded secret on this line into an environment variable (process.env).'],
      };
    },
  },

  'AGNI-SEC-003': {
    actions: [
      'Remove the key file from the repository and stop tracking it (git rm --cached).',
      'Add *.pem, *.key and id_rsa* to .gitignore.',
      'Rotate the key, because it was already committed and must be treated as leaked.',
    ],
    prompt:
      'Never commit private keys. Store them outside the repository and load them from a path or secret manager at runtime.',
    rules: [
      'Never commit a private key, certificate or keystore to the repository.',
      'Load keys from a path outside the repo or from a secret manager.',
      'Add *.pem, *.key and id_rsa* to .gitignore.',
      'Rotate any key that has ever been committed.',
    ],
    check: { mode: 'absent', pattern: '-----BEGIN [A-Z ]*PRIVATE KEY-----' },
    edit: () => ({
      file: '.gitignore',
      remove: [],
      add: ['*.pem', '*.key', '*.p12', 'id_rsa*'],
    }),
  },

  'AGNI-SEC-004': {
    actions: [
      'Move the signing secret into an environment variable such as JWT_SECRET.',
      'Rotate the secret and invalidate tokens signed with the old value.',
      'Reject startup when the secret is missing instead of falling back to a default.',
    ],
    prompt:
      'Never hardcode a JWT or session signing secret. Read it from process.env.JWT_SECRET and rotate it if it was ever committed.',
    rules: [
      'Never hardcode a signing secret (JWT, session or cookie).',
      'Read signing secrets from environment variables.',
      'Fail to start when the secret is missing; never fall back to a default.',
      'Rotate the secret if it was ever committed.',
    ],
    check: {
      mode: 'absent',
      pattern:
        '(jwt_?secret|secret|signing_?key|secretorprivatekey)[^=\\n]*[:=]\\s*[\'"][^\'"]{8,}[\'"]',
    },
    edit: (ctx) => {
      const assignment = ctx.line.match(/([A-Za-z_$][\w$]*)\s*[:=]\s*(['"`])([^'"`]+)\2/);
      if (assignment) {
        const name = /secret/i.test(assignment[1]) ? assignment[1] : 'JWT_SECRET';
        return {
          remove: [ctx.line],
          add: [ctx.line.replace(assignment[2] + assignment[3] + assignment[2], `process.env.${envName(name)}`)],
        };
      }
      const literal = ctx.line.match(/,\s*(['"`])([^'"`]{8,})\1/);
      if (literal) {
        return { remove: [ctx.line], add: [ctx.line.replace(literal[0], ', process.env.JWT_SECRET')] };
      }
      return {
        remove: [ctx.line],
        add: ['// Replace the hardcoded signing secret with process.env.JWT_SECRET.'],
      };
    },
  },

  'AGNI-SEC-002': {
    actions: [
      'Delete the demo or default credentials from the page, README or seed data.',
      'Require every account to set a strong, unique password on first use.',
      'Refuse well-known passwords such as "admin", "password" or "123456".',
    ],
    prompt:
      'Never publish working usernames and passwords in page content, documentation or seed data. Create accounts through a proper first-run flow instead.',
    rules: [
      'Never write a working username and password into page content, a README or seed data.',
      'Do not add "demo login" notes that contain a real credential.',
      'Require a strong password for every seeded or demo account.',
      'Reject well-known passwords such as "admin" or "password".',
    ],
    check: {
      mode: 'absent',
      pattern:
        '(password|passwd|pwd)\\s*[:=]\\s*[\'"`]?[^\\s\'"`<]{3,}|(admin|root|demo|guest)\\s*/\\s*\\S',
    },
    edit: (ctx) => ({ remove: [ctx.line], add: [] }),
  },

  // --- Cryptography ------------------------------------------------------------
  'AGNI-CRYPTO-001': {
    actions: [
      'Store passwords with a slow key-derivation function such as bcrypt or argon2.',
      'Use a per-user salt (bcrypt and argon2 do this for you) and a sensible cost factor.',
      'Never store or compare a raw password; always compare the submitted value against the hash.',
    ],
    prompt:
      'Hash passwords with bcrypt or argon2 before storing them, and compare using the library verify function. Never store, hash with md5/sha1, or compare raw passwords.',
    rules: [
      'Hash passwords with bcrypt or argon2 before storing them.',
      'Never use md5 or sha1 for passwords.',
      'Never store a raw password field.',
      'Compare a submitted password with the library verify function, not with ===.',
    ],
    check: {
      mode: 'absent',
      pattern: 'createHash\\(\\s*[\'"](md5|sha1)[\'"]|password\\s*:\\s*(req|request)\\.body',
    },
    edit: (ctx) => {
      const weakHash = ctx.line.match(/createHash\(\s*['"`](md5|sha1|sha-1)['"`]/i);
      if (weakHash) {
        const prefix = ctx.line.match(/^(\s*(?:const|let|var)\s+[\w$]+\s*=\s*)/)?.[1] ?? '';
        return {
          remove: [ctx.line],
          add: [`${prefix}await bcrypt.hash(password, 12); // never hash passwords with ${weakHash[1]}`],
        };
      }
      const store = ctx.line.match(/^(\s*)(password|passwd|pass)\s*:\s*(.+?)(,?)\s*$/i);
      if (store) {
        return {
          remove: [ctx.line],
          add: [`${store[1]}${store[2]}: await bcrypt.hash(${store[3]}, 12)${store[4]}`],
        };
      }
      const imported = ctx.line.match(/from\s+['"`](md5|sha1)['"`]/i);
      if (imported) {
        return {
          remove: [ctx.line],
          add: [`// Remove the "${imported[1]}" hashing package and use bcrypt or argon2 for passwords.`],
        };
      }
      return {
        remove: [ctx.line],
        add: ['// Hash this password with bcrypt or argon2 instead of a raw value or a weak hash.'],
      };
    },
  },

  'AGNI-CRYPTO-002': {
    actions: [
      'Replace Math.random() with a cryptographic source (crypto.randomUUID or crypto.randomBytes).',
      'Make sure crypto is imported (node:crypto) where it is used.',
      'Re-issue any token that was generated with the predictable value.',
    ],
    prompt:
      'Generate tokens, ids, nonces and salts with crypto.randomUUID() or crypto.randomBytes(). Never use Math.random() for anything security related.',
    rules: [
      'Never generate a token, id, nonce, salt or reset code with Math.random().',
      'Use crypto.randomUUID() or crypto.randomBytes() for security values.',
      'Do not derive security values from timestamps or counters either.',
    ],
    check: { mode: 'absent', pattern: 'Math\\.random\\(\\)' },
    edit: (ctx) => ({
      remove: [ctx.line],
      add: [
        ctx.line.replace(
          /Math\.random\(\)(?:\.toString\(\d+\))?(?:\.slice\([^)]*\))?/,
          'crypto.randomUUID()',
        ),
      ],
    }),
  },

  // --- Injection ---------------------------------------------------------------
  'AGNI-INJ-001': {
    actions: [
      'Use parameterised queries: pass values as bound parameters, never join them into the SQL text.',
      'Let the driver or ORM bind the values; do not "escape" quotes by hand.',
      'Return a generic message and keep database errors away from the client.',
    ],
    prompt:
      'Build every SQL statement with parameter placeholders and pass the values in an array. Never concatenate or template request data into SQL.',
    rules: [
      'Use parameterised queries for every value that reaches SQL.',
      'Never concatenate or template request values into a SQL string.',
      'Let the driver bind the values; do not escape quotes by hand.',
      'Hide database errors from the client and return a generic message.',
    ],
    check: { mode: 'absent', pattern: '(query|execute|raw)\\s*\\(\\s*[\'"`][^\'"`]*[\'"`]\\s*\\+' },
    edit: (ctx) => {
      const concat = ctx.line.match(/([\w$.]+)\s*\(\s*(['"])([^'"]*)\2\s*\+\s*([^()]+?)\s*\)/);
      const standalone = /^\s*[\w$.]+\s*\(.*\)\s*;?\s*$/.test(ctx.line);
      if (concat && standalone) {
        const [, sink, quote, sql, value] = concat;
        return {
          remove: [ctx.line],
          add: [`${sink}(${quote}${sql}?${quote}, [${value.trim()}])`],
        };
      }
      return guard([
        '// Pass values as bound parameters; never join request data into the SQL text.',
        "// e.g. db.query('SELECT * FROM users WHERE id = $1', [req.params.id]);",
      ]);
    },
  },

  'AGNI-INJ-002': {
    actions: [
      'Do not pass user input to exec(), eval() or new Function().',
      'Run a fixed program with execFile/spawn and pass arguments as an array (no shell).',
      'Validate the argument against an allow-list before using it.',
    ],
    prompt:
      'Never run user input as a shell command or as code. Use execFile or spawn with a fixed program, argument arrays and shell disabled.',
    rules: [
      'Never pass request data into exec(), eval() or new Function().',
      'Use execFile/spawn with a fixed program and arguments passed as an array.',
      'Set shell: false and validate the argument against an allow-list.',
    ],
    check: {
      mode: 'present',
      pattern: 'execFile|spawn\\(\\s*[\'"][^\'"]+[\'"]\\s*,\\s*\\[',
    },
    edit: (ctx) => {
      const exec = ctx.line.match(/exec\s*\(\s*([^)]+?)\s*\)/);
      if (exec) {
        return guard([
          '// Never pass user input to exec(). Run a fixed program and pass arguments as an array:',
          `// execFile('git', ['log', ${exec[1].trim()}], { shell: false }, cb);`,
        ]);
      }
      return guard([
        '// Never run user input as a shell command or as code.',
        '// Use a fixed program with execFile/spawn, arguments as an array and shell disabled.',
      ]);
    },
  },

  'AGNI-INJ-003': {
    actions: [
      'Coerce every value to the type you expect before building a database filter.',
      'Reject keys that start with "$" so a user cannot supply query operators.',
      'Never pass req.body straight into a MongoDB-style filter.',
    ],
    prompt:
      'Build database filters from validated scalars. Reject "$" operator keys and never pass a raw request object as a filter.',
    rules: [
      'Build filters from validated scalars, not a raw request object.',
      'Reject keys starting with "$" so operators cannot be injected.',
      'Cast ids with String(...) or ObjectId(...) before use.',
    ],
    check: { mode: 'present', pattern: 'String\\(|sanitiz|ObjectId|typeof .*=== \'string\'' },
    edit: () =>
      guard([
        '// Build the filter from validated scalars and reject "$" operators:',
        "// const filter = { email: String(req.body.email) };",
      ]),
  },

  'AGNI-INJ-004': {
    actions: [
      'Render user input as text, not as HTML (textContent / framework escaping).',
      'If HTML is genuinely required, sanitise it first (for example with DOMPurify).',
      'Avoid dangerouslySetInnerHTML and innerHTML for anything user controlled.',
    ],
    prompt:
      'Render untrusted data as text. Do not use innerHTML, outerHTML, document.write or dangerouslySetInnerHTML with user input; sanitise HTML when it is unavoidable.',
    rules: [
      'Never assign user input to innerHTML or outerHTML.',
      'Never use dangerouslySetInnerHTML with untrusted data.',
      'Sanitise HTML with a vetted library when raw HTML is unavoidable.',
    ],
    check: { mode: 'absent', pattern: '\\.innerHTML\\s*=|dangerouslySetInnerHTML' },
    edit: (ctx) => {
      if (/\.innerHTML\s*=/.test(ctx.line)) {
        return { remove: [ctx.line], add: [ctx.line.replace('.innerHTML', '.textContent')] };
      }
      if (/\.outerHTML\s*=/.test(ctx.line)) {
        return { remove: [ctx.line], add: [ctx.line.replace('.outerHTML', '.textContent')] };
      }
      if (/dangerouslySetInnerHTML/.test(ctx.line)) {
        return guard([
          '// Render the value as text instead: <div>{value}</div>',
          '// If HTML is required, sanitise it first (for example with DOMPurify).',
        ]);
      }
      return guard(['// Write a text node or textContent instead of injecting raw HTML.']);
    },
  },

  'AGNI-INJ-005': {
    actions: [
      'Reduce the user value to a file name with path.basename and ignore any directory part.',
      'Resolve the final path and confirm it stays inside the intended base folder.',
      'Reject the request when the resolved path escapes the base folder.',
    ],
    prompt:
      'Never join user input straight onto a filesystem path. Use path.basename and verify the resolved path stays inside the base folder.',
    rules: [
      'Reduce any user-supplied path to a file name with path.basename.',
      'Resolve the full path and confirm it stays inside the base folder.',
      'Reject requests whose resolved path escapes the base folder.',
    ],
    check: { mode: 'present', pattern: 'basename|normalize\\(|resolve\\(' },
    edit: () =>
      guard([
        '// Only use the file name from user input and keep it inside the base folder:',
        '//   const name = path.basename(userValue);',
        '//   const full = path.join(BASE_DIR, name);',
        "//   if (!full.startsWith(BASE_DIR)) throw new Error('Invalid path');",
      ]),
  },

  'AGNI-INJ-006': {
    actions: [
      'Do not fetch a URL taken directly from the request.',
      'Match the host against a fixed allow-list and reject everything else.',
      'Block internal ranges and cloud metadata addresses (169.254.169.254, localhost, private IPs).',
    ],
    prompt:
      'Never make a server-side request to a URL from user input. Validate the host against a fixed allow-list and block internal and metadata addresses.',
    rules: [
      'Never fetch a URL supplied directly by the user.',
      'Validate the host against a fixed allow-list before the request.',
      'Block private IP ranges and cloud metadata endpoints.',
    ],
    check: { mode: 'present', pattern: 'allowlist|ALLOWED_HOSTS|allowedHosts|isAllowed|ALLOWED' },
    edit: () =>
      guard([
        '// Do not fetch a URL from the request. Match the host against a fixed allow-list',
        '// and reject internal and metadata addresses before making the request.',
      ]),
  },

  'AGNI-INJ-007': {
    actions: [
      'Redirect only to a fixed allow-list of internal paths, never to a value from the request.',
      'Fall back to a safe default (for example "/") when the target is not allowed.',
      'Verify the resolved URL points at your own host before redirecting.',
    ],
    prompt:
      'Never redirect to a URL taken from the request. Compare the target with a fixed allow-list of internal paths and fall back to a safe default.',
    rules: [
      'Never redirect to a destination supplied by the user.',
      'Redirect only to a fixed allow-list of internal paths.',
      'Fall back to a safe default when the target is not allowed.',
    ],
    check: { mode: 'present', pattern: 'ALLOWED|allowlist|startsWith\\([\'"]/' },
    edit: () =>
      guard([
        '// Only redirect to a fixed allow-list of internal paths:',
        "// const target = ALLOWED.includes(next) ? next : '/';",
      ]),
  },

  // --- Authentication and access control ---------------------------------------
  'AGNI-AUTH-001': {
    actions: [
      'Add an authentication check in front of the route (a shared middleware).',
      'Return 401 when the caller has no valid login, before touching the database.',
      'Run Agniparikshe again and confirm the route rejects anonymous callers.',
    ],
    prompt:
      'Every route that returns or changes data must require a logged-in user. Add shared auth middleware instead of trusting the route to check by hand.',
    rules: [
      'Every route that returns or changes data must require a logged-in user.',
      'Return 401 before touching the database when there is no valid login.',
      'Use one shared auth check on every route, not a per-route hand check.',
    ],
    check: { mode: 'present', pattern: 'requireAuth|requireUser|ensureLoggedIn|isAuthenticated|authMiddleware' },
    edit: (ctx) => {
      const route = ctx.line.match(
        /\b(app|router|server|api)\.(get|post|put|patch|delete)\s*\(\s*(['"`])([^'"`]+)\3/,
      );
      if (route) {
        return guard([
          '// Require a logged-in user before this route runs.',
          `${route[1]}.use(${route[3]}${route[4]}${route[3]}, requireAuth);`,
        ]);
      }
      return guard(['// Add an authentication check in front of this route and return 401 when it fails.']);
    },
  },

  'AGNI-AUTH-002': {
    actions: [
      'Read the session at the top of the handler and return 401 when there is none.',
      'Keep the check at the top of every route handler and Server Action.',
      'Run Agniparikshe again and confirm the route rejects anonymous callers.',
    ],
    prompt:
      'Every Next.js route handler and Server Action that touches data must read the session first and return 401 when the caller is not logged in.',
    rules: [
      'Every data route handler and Server Action must check the session first.',
      'Return 401 immediately when there is no logged-in user.',
      'Never reach the database before the session check.',
    ],
    check: { mode: 'present', pattern: 'auth\\(\\)|getServerSession|requireUser|session' },
    edit: (ctx) => ({
      remove: [ctx.line],
      add: [
        ctx.line,
        '  const session = await auth();',
        "  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });",
      ],
    }),
  },

  'AGNI-AUTHZ-001': {
    actions: [
      'Add the current user to the query so a record is only returned to its owner.',
      'Return 404 or 403 when the record does not belong to the logged-in user.',
      'Run Agniparikshe again and confirm the attack is blocked.',
    ],
    prompt:
      'Every lookup by id must also filter by the logged-in user. Never trust an id from the URL; return 403 or 404 when the record belongs to someone else.',
    rules: [
      'Filter every record lookup by the logged-in user.',
      'Never trust an id taken from the URL.',
      'Return 403 or 404 when a record belongs to another user.',
      'Read the current user from the verified session, never from the request body.',
    ],
    check: { mode: 'present', pattern: 'ownerId|user_id|userId|auth\\.uid|owner_id' },
    edit: () =>
      guard([
        '// Only return the record when it belongs to the logged-in user:',
        '//   add { ownerId: session.user.id } to the query filter,',
        '//   and return 404 when no row matches.',
      ]),
  },

  'AGNI-AUTHZ-002': {
    actions: [
      'Copy only the fields a user is allowed to change onto the record.',
      'Never spread or assign the whole request body into a create or update.',
      'Reject or ignore privileged fields such as role, isAdmin or balance.',
    ],
    prompt:
      'Copy only the fields a user may change onto a record. Never pass the whole request body into create or update.',
    rules: [
      'Only copy the fields a user is allowed to change onto a record.',
      'Never spread or assign the whole request body onto a record.',
      'Never let a user set role, isAdmin, balance or another privileged field.',
    ],
    check: { mode: 'present', pattern: 'pick\\(|ALLOWED_FIELDS|allowedFields|allowed' },
    edit: (ctx) => {
      const body = ctx.line.match(/(req|request)\.body/);
      if (body) {
        return {
          remove: [ctx.line],
          add: [ctx.line.replace(body[0], `pick(${body[0]}, ALLOWED_FIELDS)`)],
        };
      }
      return {
        remove: [ctx.line],
        add: ['// Copy only the allowed fields onto the record; never spread the whole request body.'],
      };
    },
  },

  'AGNI-AUTHZ-003': {
    actions: [
      'Check that the caller has an administrator role or the required permission.',
      'Return 403 when the role check fails, after the login check.',
      'Keep the role check on the server, never only in the user interface.',
    ],
    prompt:
      'Admin and management routes must verify the caller\'s role or permission on the server and return 403 when it is missing.',
    rules: [
      'Every admin or management route must verify the caller\'s role or permission.',
      'Return 403 when the role check fails.',
      'Keep the role check on the server, not only in the user interface.',
    ],
    check: { mode: 'present', pattern: 'requireRole|isAdmin|role|permission|can\\(' },
    edit: () =>
      guard([
        '// Require an administrator before this action runs:',
        "//   if (session.user.role !== 'admin') return res.status(403).end();",
        "//   or add requireRole('admin') to the route's middleware chain.",
      ]),
  },

  'AGNI-AUTH-003': {
    actions: [
      'Store passwords as a bcrypt or argon2 hash and compare with the library verify function.',
      'Replace the direct comparison with await bcrypt.compare(submitted, storedHash).',
      'A failed comparison must not reveal which part was wrong.',
    ],
    prompt:
      'Compare passwords with bcrypt.compare or argon2.verify, never with === or ==. Store and compare hashes, not the raw password.',
    rules: [
      'Never compare passwords with === or ==.',
      'Use bcrypt.compare or argon2.verify to check a submitted password.',
      'Store passwords only as a hash.',
    ],
    check: { mode: 'present', pattern: 'bcrypt\\.compare|argon2\\.verify|timingSafeEqual' },
    edit: (ctx) => {
      const compare = ctx.line.match(
        /([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[[^\]]+\])*)\s*(===|==|!==|!=)\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[[^\]]+\])*)/,
      );
      if (compare) {
        const [, left, op, right] = compare;
        const negated = op === '!==' || op === '!=';
        const call = `await bcrypt.compare(${left}, ${right})`;
        return {
          remove: [ctx.line],
          add: [ctx.line.replace(compare[0], negated ? `!(${call})` : call)],
        };
      }
      return {
        remove: [ctx.line],
        add: ['// Compare the submitted password with a stored bcrypt hash, not with ==.'],
      };
    },
  },

  'AGNI-CSRF-001': {
    actions: [
      'Add a CSRF token to every state-changing form and verify it on the server.',
      'Use a maintained library (csrf-csrf, lusca) or the framework\'s built-in protection.',
      'Reject state-changing requests whose token is missing or wrong.',
    ],
    prompt:
      'When using cookie sessions, protect every POST, PUT, PATCH and DELETE route with a CSRF token that the server verifies.',
    rules: [
      'Protect every state-changing route with a CSRF token.',
      'Verify the token on the server and reject requests without it.',
      'Use a maintained CSRF library rather than a hand-rolled check.',
    ],
    check: { mode: 'present', pattern: 'csrf|csrfToken|doubleSubmit' },
    edit: () =>
      guard([
        '// Protect state-changing routes with a CSRF token.',
        '// e.g. app.use(csrfProtection); before the routes are declared.',
      ]),
  },

  // --- Configuration, logging and dependencies ---------------------------------
  'AGNI-RLS-001': {
    actions: [
      'Turn on Row Level Security for the table and add a policy that checks auth.uid().',
      'Never ship a policy that uses USING (true) for anonymous users.',
      'Apply the change in a new migration so it is versioned.',
    ],
    prompt:
      'Supabase tables reachable through the public API must enable Row Level Security, with policies restricted to the authenticated owner. Never use USING (true) for anon.',
    rules: [
      'Enable Row Level Security on every Supabase table used by the app.',
      'Write policies that restrict rows to the authenticated owner (auth.uid()).',
      'Never ship a policy that allows everyone with USING (true).',
    ],
    check: { mode: 'present', pattern: 'enable row level security' },
    edit: (ctx) => {
      if (/using\s*\(\s*true\s*\)/i.test(ctx.line) || /with\s+check\s*\(\s*true\s*\)/i.test(ctx.line)) {
        return { remove: [ctx.line], add: [ctx.line.replace(/\btrue\b/gi, 'auth.uid() = user_id')] };
      }
      const table = ctx.line
        .match(/create\s+table\s+(?:if\s+not\s+exists\s+)?([A-Za-z0-9_".`[\]]+)/i)?.[1]
        ?.replace(/["'`\[\]]/g, '') ?? 'your_table';
      const simple = table.split('.').pop() ?? table;
      return {
        file: `supabase/rls-${slug(simple)}.sql`,
        newFile: true,
        remove: [],
        add: [
          `alter table ${table} enable row level security;`,
          '',
          `create policy "${simple}_owner" on ${table}`,
          '  for all to authenticated',
          '  using (auth.uid() = user_id)',
          '  with check (auth.uid() = user_id);',
        ],
      };
    },
  },

  'AGNI-CONF-001': {
    actions: [
      'Replace the wildcard origin with the exact origin(s) that must call the API.',
      'Read the allowed origin from configuration instead of hardcoding "*".',
      'Never combine a wildcard origin with credentials.',
    ],
    prompt:
      'Never allow every origin with "*". Set CORS to the exact origin(s) that must call the API and never combine a wildcard with credentials.',
    rules: [
      'Never allow any origin with "*" in CORS.',
      'Allow only the exact origin(s) that need access.',
      'Never combine a wildcard origin with credentials.',
    ],
    check: {
      mode: 'absent',
      pattern: 'origin\\s*:\\s*([\'"]\\*[\'"]|true)|Access-Control-Allow-Origin[\'"]?\\s*:\\s*[\'"]\\*[\'"]',
    },
    edit: (ctx) => {
      if (/origin\s*:\s*(['"`]\*['"`]|true)/.test(ctx.line)) {
        return {
          remove: [ctx.line],
          add: [ctx.line.replace(/origin\s*:\s*(['"`]\*['"`]|true)/, 'origin: process.env.ALLOWED_ORIGIN')],
        };
      }
      if (/(['"`])\*\1/.test(ctx.line) && /allow-origin/i.test(ctx.line)) {
        return { remove: [ctx.line], add: [ctx.line.replace(/(['"`])\*\1/, 'process.env.ALLOWED_ORIGIN')] };
      }
      const empty = ctx.line.match(/\bcors\s*\(\s*\)/);
      if (empty) {
        return {
          remove: [ctx.line],
          add: [ctx.line.replace(empty[0], 'cors({ origin: process.env.ALLOWED_ORIGIN })')],
        };
      }
      return {
        remove: [ctx.line],
        add: ['// Set CORS to the exact origin(s) that need access: origin: process.env.ALLOWED_ORIGIN'],
      };
    },
  },

  'AGNI-CONF-002': {
    actions: [
      'Send the client a generic error message and a 500 status.',
      'Log the full error and stack on the server only.',
      'Never return error.stack, file paths or library versions to the client.',
    ],
    prompt:
      'Never send stack traces or raw error objects to the client. Log details on the server and return a generic message with status 500.',
    rules: [
      'Never send error.stack or a raw error object to the client.',
      'Return a generic message and status 500.',
      'Log the details on the server only.',
    ],
    check: { mode: 'absent', pattern: '\\.stack' },
    edit: (ctx) => {
      const receiver =
        ctx.line.match(/([\w$]+)\.(?:send|json|end|write|sendStatus|reply)\s*\(/)?.[1] ?? 'res';
      return {
        remove: [ctx.line],
        add: [
          `${receiver}.status(500).json({ error: 'Internal server error' });`,
          '// Log the details on the server; never send error.stack to the client.',
        ],
      };
    },
  },

  'AGNI-LOG-001': {
    actions: [
      'Remove secrets, tokens and passwords from log statements.',
      'Log an id, a boolean or a masked value instead of the secret.',
      'Review log sinks so secrets are not shipped to third-party services.',
    ],
    prompt:
      'Never log passwords, tokens, keys or credentials. Log an identifier or a boolean instead, and redact sensitive fields.',
    rules: [
      'Never log a password, token, key or credential.',
      'Log identifiers or booleans instead of secret values.',
      'Redact sensitive fields before they reach a log sink.',
    ],
    check: {
      mode: 'absent',
      pattern:
        '\\.(log|info|warn|error|debug|trace)\\s*\\([^)]*(password|token|secret|api[_-]?key|credential)',
    },
    edit: (ctx) => {
      const call = ctx.line.match(/([\w$.]+\.(?:log|info|warn|error|debug|trace|fatal|verbose)\s*\()([\s\S]*)(\)\s*;?\s*)$/);
      if (call && !/[()]/.test(call[2])) {
        const args = call[2]
          .split(',')
          .map((arg) => (SECRET_ARG_RE.test(arg) ? "'[redacted]'" : arg.trim()))
          .join(', ');
        return { remove: [ctx.line], add: [`${call[1]}${args}${call[3]}`] };
      }
      return {
        remove: [ctx.line],
        add: ['// Never log secrets or tokens; log an id or a boolean instead.'],
      };
    },
  },

  'AGNI-DEP-002': {
    actions: [
      'Upgrade the dependency to the fixed version shown in the diff.',
      'Reinstall and run the test suite to confirm nothing broke.',
      'Turn on dependency scanning so this is caught automatically next time.',
    ],
    prompt:
      'Pin dependencies to versions without a known advisory. Check for a fixed release before adding or keeping a package.',
    rules: [
      'Never keep a dependency version with a known advisory.',
      'Upgrade to the fixed release as soon as it exists.',
      'Run dependency scanning in CI.',
    ],
    check: { mode: 'present', pattern: '"@@"' },
    edit: (ctx) => {
      const dep = ctx.line.match(/"([^"]+)"\s*:\s*"([^"]+)"/);
      if (dep) {
        const fixed = fixedVersionFor(dep[1]);
        if (fixed) {
          return {
            remove: [ctx.line],
            add: [ctx.line.replace(/:\s*"[^"]+"/, `: "^${fixed}"`)],
          };
        }
      }
      return {
        remove: [ctx.line],
        add: ['// Upgrade this dependency to a version without the known advisory.'],
      };
    },
  },

  'AGNI-PKG-001': {
    actions: [
      'Remove the dependency that does not exist on npm.',
      'Replace it with a package you have verified, or remove the import that used it.',
      'Do not install a package name you have not confirmed on the registry.',
    ],
    prompt:
      'Only use dependencies that exist on the npm registry and that you have verified. Never add a package name you have not confirmed.',
    rules: [
      'Never depend on a package name that is not published on npm.',
      'Verify every new dependency on the registry before adding it.',
      'Remove the import as well when you remove the dependency.',
    ],
    check: { mode: 'absent', pattern: '"@@"' },
    edit: (ctx) => ({
      remove: [ctx.line],
      add: [],
    }),
  },
};

// The two recipes above use a placeholder pattern because their check depends on
// the package name in the offending line; fill it in at build time.
function checkFor(ruleId: string, line: string, base: Check): Check {
  if (base.pattern !== '"@@"') return base;
  const name = line.match(/"([^"]+)"/)?.[1];
  if (!name) return { mode: base.mode, pattern: `${ruleId}` };
  if (ruleId === 'AGNI-DEP-002') {
    const fixed = fixedVersionFor(name);
    return fixed
      ? { mode: 'present', pattern: `"${name}"\\s*:\\s*"[~^]?${fixed.replace(/\./g, '\\.')}` }
      : { mode: 'absent', pattern: `"${name}"\\s*:\\s*"[~^]?[0-3]` };
  }
  // AGNI-PKG-001: the made-up package name should be gone.
  return { mode: 'absent', pattern: `"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:` };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

const GENERIC_ACTIONS = [
  'Review the flagged line and apply the safe pattern described in the explanation.',
  'Add a test that fails if the flaw comes back.',
];

/**
 * Build the fix kit for one finding. Always returns a diff and a guardrails
 * bundle; when the rule has no bespoke recipe the line is replaced with a
 * plain, honest instruction instead of a fabricated rewrite.
 */
export function buildRemediation(input: RemediationInput): Remediation {
  const lines = input.fileText ? input.fileText.split(/\r?\n/) : [];
  const start = Math.max(1, input.startLine);
  const end = Math.max(start, input.endLine || start);
  const known = input.knownLine && input.knownLine.length > 0 ? input.knownLine : undefined;
  const hunk = known ? [known] : lines.slice(start - 1, end);
  const line = hunk[0] ?? input.evidenceSnippet.split(/\r?\n/)[0] ?? '';

  const recipe = RECIPES[input.ruleId];
  const ctx: EditContext = {
    hunk,
    line,
    filePath: input.filePath,
    fileText: input.fileText,
    startLine: start,
  };
  const edit = recipe ? recipe.edit(ctx) : guard(['// Apply the safe pattern described in the finding overview.']);
  const remove = hunk.length === 0 ? [] : edit.remove;
  const target = edit.file ?? input.filePath;

  const check = recipe ? checkFor(input.ruleId, line, recipe.check) : { mode: 'absent' as const, pattern: '' };
  const actions = recipe?.actions ?? GENERIC_ACTIONS;
  const prompt =
    recipe?.prompt ??
    `Fix the "${input.title}" issue in ${input.filePath} and make sure the safe pattern from the overview is followed.`;
  const rules = recipe?.rules ?? [
    `Never introduce "${input.title}" again.`,
    'Prefer the framework\'s safe API over a hand-written workaround.',
  ];

  return {
    diff: unify(target, start, remove, edit.add, Boolean(edit.newFile)),
    filesChanged: [target],
    userActions: actions,
    saferPrompt: prompt,
    rulesFile: { fileName: '.cursorrules', content: rulesContent(rules) },
    regressionTest: regressionTest(input, check),
  };
}
