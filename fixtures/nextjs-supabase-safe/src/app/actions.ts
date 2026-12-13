'use server';

import { supabase } from '@/lib/db';
import { getUser } from '@/lib/auth';

// Safe Server Action: requires a valid user and only touches their own order.
export async function deleteOrder(orderId: string) {
  const user = await getUser();
  if (!user) {
    throw new Error('Unauthorized');
  }
  await supabase.from('orders').delete().eq('id', orderId).eq('user_id', user.id);
}
