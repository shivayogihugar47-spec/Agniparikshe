// Public health check: no database access, so it must not be flagged.
export async function GET() {
  return Response.json({ ok: true });
}
