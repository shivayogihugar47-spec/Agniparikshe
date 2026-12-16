import { connection } from 'next/server';
import { runGit } from '@/lib/server/clone';

/** Small health probe: reports that the API is up and whether git is installed. */
export async function GET() {
  await connection();

  let git = false;
  try {
    const out = await runGit(['--version'], { timeoutMs: 5_000 });
    git = /git version/i.test(out);
  } catch (err) {
    console.error('[health] git check failed:', err instanceof Error ? err.message : err);
  }

  return Response.json({ ok: true, git });
}
