import { connection } from 'next/server';
import { isAuthConfigured } from '@/auth';

export async function GET() {
  await connection();
  return Response.json({ configured: isAuthConfigured() });
}
