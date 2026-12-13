import { supabase } from './db';

export async function getUser() {
  const { data } = await supabase.auth.getUser();
  return data.user;
}
