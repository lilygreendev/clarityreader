import { supabase } from '@/integrations/supabase/client';

export const REQUIRE_AUTH_EVENT = 'clarity:require-auth';

/** Ask the user to create an account / sign in to use a feature. */
export function promptSignIn(feature: string) {
  window.dispatchEvent(new CustomEvent(REQUIRE_AUTH_EVENT, { detail: { feature } }));
}

/** Returns true when signed in; otherwise opens the sign-up prompt and returns false. */
export async function requireAuth(feature: string): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return true;
  promptSignIn(feature);
  return false;
}
