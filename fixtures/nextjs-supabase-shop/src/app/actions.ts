'use server';

import { supabase } from '@/lib/db';

// Vulnerable Server Action: anyone can call it to delete an order.
export async function deleteOrder(orderId: string) {
  await supabase.from('orders').delete().eq('id', orderId);
}
