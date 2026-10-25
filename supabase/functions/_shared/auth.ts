import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

/** Returns the signed-in user's id, or null when the request has no valid user session. */
export async function getAuthedUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  if (!token || token === Deno.env.get('SUPABASE_ANON_KEY')) return null;
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub || data.claims.role !== 'authenticated') return null;
  return data.claims.sub as string;
}
