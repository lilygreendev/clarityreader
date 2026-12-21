import { safeLocal } from '@/lib/safeStorage';

/**
 * Master switch for the imported Project Gutenberg discovery list in "Find a book".
 * Turned on in preview on 2026-12-21 on the owner's answer. Turning it on only adds
 * outbound links: discovery records have no permissions and no text, and nothing here
 * can change that.
 */
export const GUTENBERG_DISCOVERY_ENABLED = true;

const PREVIEW_KEY = 'clarity-preview-gutenberg';

/** The development server may switch the list on for one browser, so checks can run while it is off for everyone. */
export function gutenbergDiscoveryOn(): boolean {
  if (GUTENBERG_DISCOVERY_ENABLED) return true;
  try { return Boolean(import.meta.env?.DEV) && safeLocal.getItem(PREVIEW_KEY) === 'on'; } catch { return false; }
}
