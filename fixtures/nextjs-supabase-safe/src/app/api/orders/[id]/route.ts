import { supabase } from '@/lib/db';
import { getUser } from '@/lib/auth';

// Safe: checks the user and only returns orders that belong to them.
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const user = await getUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }
  const order = await supabase.from('orders').select().eq('id', params.id).eq('user_id', user.id);
  return Response.json(order);
}
