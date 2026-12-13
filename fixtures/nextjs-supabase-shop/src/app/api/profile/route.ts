import { supabase } from '@/lib/db';
import { getUser } from '@/lib/auth';

// Safe: the handler checks the user and filters by user.id.
export async function GET() {
  const user = await getUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }
  const profile = await supabase.from('profiles').select().eq('id', user.id);
  return Response.json(profile);
}
