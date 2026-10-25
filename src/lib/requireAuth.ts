import { supabase } from '@/integrations/supabase/client';

export const REQUIRE_AUTH_EVENT = 'clarity:require-auth';

/** Ask the user to create an account / sign in to use a feature. */
export function promptSignIn(feature: string) {
  window.dispatchEvent(new CustomEvent(REQUIRE_AUTH_EVENT, { detail: { feature } }));
}

/** Returns true when signed in with a valid (refreshed if needed) session; otherwise opens the sign-up prompt. */
export async function requireAuth(feature: string): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  let session = data.session;
  // Refresh stale/expiring tokens so the server doesn't reject them
  if (session && (session.expires_at ?? 0) * 1000 < Date.now() + 30_000) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    session = refreshed.session;
  }
  if (session) return true;
  promptSignIn(feature);
  return false;
}

/**
 * Calls the AI text function. Returns the result string, or null when the
 * user needs to sign in (the sign-up prompt is opened automatically).
 */
export async function invokeAiText(
  text: string,
  action: 'define' | 'simplify',
  feature: string,
): Promise<string | null> {
  if (!(await requireAuth(feature))) return null;
  const { data, error } = await supabase.functions.invoke('ai-text', { body: { text, action } });
  if (error) {
    const status = (error as any)?.context?.status;
    if (status === 401) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      promptSignIn(feature);
      return null;
    }
    throw error;
  }
  return data?.result ?? '';
}
