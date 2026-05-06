
# Plan: OCR PDF Fallback + Auth & Cloud Sessions

## Part 1: OCR Fallback for PDF Text Extraction

The current `parse-document` edge function has a basic PDF text extractor that fails on image-based/scanned PDFs. We'll add an AI-powered OCR fallback.

**Approach:** When the basic PDF parser extracts < 50 characters, convert the PDF to base64 and send it to the Lovable AI Gateway (Gemini Flash) for vision-based text extraction. This handles scanned PDFs, image-only PDFs, and PDFs with custom font encodings.

**Changes:**
- `supabase/functions/parse-document/index.ts` — Add OCR fallback using Gemini 2.5 Flash via Lovable AI Gateway when basic extraction fails

## Part 2: Magic-Link Auth + Cloud-Synced Sessions

### Database Setup
Create tables for:
- `profiles` — basic user profile (user_id, display_name, created_at)
- `reading_sessions` — cloud-synced sessions (user_id, name, text, bookmarks, annotations, highlights, progress, timestamps)

All with RLS policies so users only access their own data.

### Auth Components
- `src/components/AuthModal.tsx` — Modal with magic-link email input + Google sign-in button
- `src/hooks/useAuth.ts` — Auth state management hook
- Header gets a login/avatar button
- Configure auth for magic-link (auto-confirm enabled for magic links)

### Cloud Session Sync
- `src/hooks/useSessions.ts` — Upgrade to sync with database when authenticated, fall back to localStorage when not
- Sessions include annotations and highlights (already in the type)
- On login: merge local sessions to cloud
- On logout: keep localStorage as fallback

### PWA OAuth Compatibility
- Update `vite.config.ts` to add `/~oauth` to `navigateFallbackDenylist`

## Part 3: Settings Persistence (Already Done)

Reading settings are **already persisted** in localStorage via `useReadingSettings.ts` (key: `clearread-settings`). Font, spacing, theme, and all other settings are saved and restored on load. No changes needed here.

## Technical Details

- Auth uses Lovable Cloud managed Google OAuth + magic-link email
- Sessions table stores annotations/highlights as JSONB columns
- RLS ensures users only see their own sessions
- Offline-first: localStorage always works, cloud sync is additive
- No breaking changes to existing localStorage users
