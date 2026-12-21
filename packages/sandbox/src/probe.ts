import { runDocker } from './docker';
import { SandboxError } from './errors';
import type { SandboxRequest, SandboxResponse } from './types';

/** Bodies are truncated to 64 KB before they leave the probe. */
export const MAX_BODY_BYTES = 64 * 1024;

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * The request is only allowed to reach the app through the fixed `http://target`
 * address, so we reject anything that tries to point somewhere else.
 */
export function validateSandboxRequest(req: SandboxRequest): void {
  const method = typeof req.method === 'string' ? req.method.toUpperCase() : '';
  if (!ALLOWED_METHODS.has(method)) {
    throw new SandboxError('That HTTP method is not allowed.');
  }

  const path = req.path;
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('://') ||
    path.includes('\\')
  ) {
    throw new SandboxError('That request path is not allowed.');
  }
}

/**
 * Fixed script run inside the probe container. It reads the request JSON from
 * stdin (never from arguments), calls fetch with `redirect: "manual"` and an
 * AbortController timeout, and prints exactly one JSON object to stdout.
 */
const PROBE_SCRIPT = [
  'const chunks=[];',
  "process.stdin.on('data',(c)=>chunks.push(c));",
  "process.stdin.on('end',async()=>{",
  "let out={status:0,headers:{},body:''};",
  'try{',
  "const r=JSON.parse(Buffer.concat(chunks).toString('utf8'));",
  'const ac=new AbortController();',
  'const t=setTimeout(()=>ac.abort(),r.timeoutMs||10000);',
  'try{',
  "const res=await fetch(r.url,{method:r.method,headers:r.headers||{},body:r.body,redirect:'manual',signal:ac.signal});",
  'const text=await res.text();const h={};res.headers.forEach((v,k)=>{h[k]=v;});',
  'out={status:res.status,headers:h,body:text.slice(0,65536)};',
  '}finally{clearTimeout(t);}',
  "}catch(e){out={status:0,headers:{},body:String(e&&e.message?e.message:e)};}",
  'process.stdout.write(JSON.stringify(out));',
  '});',
].join('');

function parseProbeOutput(stdout: string): SandboxResponse {
  let parsed: { status?: unknown; headers?: unknown; body?: unknown };
  try {
    parsed = JSON.parse(stdout) as typeof parsed;
  } catch {
    throw new SandboxError('The probe returned an unexpected response.', { details: stdout.trim() });
  }
  const status = typeof parsed.status === 'number' ? parsed.status : 0;
  const headers =
    parsed.headers && typeof parsed.headers === 'object'
      ? (parsed.headers as Record<string, string>)
      : {};
  const body = typeof parsed.body === 'string' ? parsed.body.slice(0, MAX_BODY_BYTES) : '';
  return { status, headers, body };
}

/**
 * Sends one request to the app by running `docker exec -i` in the probe
 * container. The request JSON travels through stdin, never through the command
 * line, and the target host is always `http://target:<port>`.
 */
export async function runProbeRequest(
  probeName: string,
  port: number,
  req: SandboxRequest,
): Promise<SandboxResponse> {
  validateSandboxRequest(req);
  const timeoutMs = req.timeoutMs ?? 10_000;
  const payload = JSON.stringify({
    url: `http://target:${port}${req.path}`,
    method: req.method.toUpperCase(),
    headers: req.headers ?? {},
    body: req.body,
    timeoutMs,
  });

  const exec = await runDocker(['exec', '-i', probeName, 'node', '-e', PROBE_SCRIPT], {
    input: payload,
    timeoutMs: timeoutMs + 5_000,
  });
  if (exec.code !== 0) {
    throw new SandboxError('The probe could not reach the app.', { details: exec.stderr.trim() });
  }
  return parseProbeOutput(exec.stdout);
}
