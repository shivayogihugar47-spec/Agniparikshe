import { supabase } from '@/lib/db';

// Vulnerable: no auth check and no owner filter. Anyone can read any order.
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const order = await supabase.from('orders').select().eq('id', params.id);
  return Response.json(order);
}
