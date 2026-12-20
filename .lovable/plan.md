# Clarity Reader: inspection report and release plan

Nothing was edited, deployed, migrated or enabled. "Tested" = run as a guest in a headless browser on the dev build with synthetic text and all outside requests blocked or stubbed. "Code" = read in source only.

## 1. Source map

| Surface | File |
|---|---|
| Page shell, tab strip, sidebar, toolbar row | `src/pages/Index.tsx` |
| Input panel | `TextInput.tsx`, `FileUpload.tsx`, `CloudImport.tsx`, `SessionManager.tsx` |
| Settings panel | `SettingsPanel.tsx`, `hooks/useReadingSettings.ts`, presets in `types/reading.ts` |
| Words panel | `DictionaryPanel.tsx`, `FlashcardMode.tsx`, `hooks/useDictionary.ts`, `lib/freeLookup.ts` |
| Stats panel | `ReadingStatsPanel.tsx`, `hooks/useReadingStats.ts` |
| Reader toolbar | `ReadingToolbar.tsx`, `ExportShare.tsx` |
| Text renderer | `ReadingDisplay.tsx`, `SelectionPopup.tsx`, `utils/textProcessor.ts`, `utils/math.ts`, `hooks/useSpeech.ts` |
| First visit | `OnboardingModal.tsx`, `InitialSetupModal.tsx`, `GuidedTour.tsx` |
| Install / extension | `vite.config.ts` (VitePWA), `PWAInstallPrompt.tsx`, `extension/*`, `public/clarity-reader-extension.zip` |

## 2. Guest journey

Tested:
- First visit: a 5-step welcome window, then a preset chooser, both cover the app. Two clicks (Skip, Skip for now) reach the reader. Escape does not close them, focus starts on the page body, and Tab moves to controls behind them (no focus trap).
- The guided tour does not open by itself; it only starts from Help.
- Try Sample: reader shows 4 paragraphs, "70 words".
- Paste and typing: the reader updates about 0.5 s after each change; there is no submit button.
- Preset (Dyslexia): font, size, spacing and focus dimming apply at once; text stays.
- Switching Input -> Settings -> Input: the reader keeps the text, but the paste field comes back empty, so the unsaved text can no longer be edited. Focus stays on the clicked tab button.
- Translate a paragraph, click again: original returns (translation is kept in memory only).
- Read from here on paragraph 2: speech starts from that paragraph's first word. As a guest the app first posts that text chunk to the `minimax-tts` function with no sign-in, gets 401, then falls back to the browser voice. Audio itself could not be heard (test browser has no voices).
- Reload: reader and paste field are empty. Settings, stats, words, notes, highlights and saved sessions remain.

Code only:
- Reading position is not stored anywhere. `progress` on a session is always 0 (`updateProgress` is never called); `useBookmarks` is unused; speech position lives in memory.
- File import and URL import both go through server functions (section 5). Scanned PDFs ask for sign-in.
- Guest Share will fail: `shared_readings.created_by` is NOT NULL defaulting to the signed-in user, and the insert policy requires sign-in. The button is still offered to guests.
- Space is captured for play/pause whenever focus is not in a text field, including on a focused button (`useKeyboardShortcuts.ts`); may block Space-to-activate. Not tested.
- Selection popup opens on mouse-up only; per-paragraph Simplify/Translate/Note buttons are hover-revealed. On touch they measured opacity 0 at 320 and 390.

## 3. Responsive behaviour (tested)

| Width | Result |
|---|---|
| 320 | Sidebar opens by default as an overlay 272 px wide with backdrop. Tabs are icon-only with no accessible name. Header content overflows by 25 px (title wraps to 4 lines). Toolbar wraps to 3 rows; smallest control 28 px. Sidebar toggle (32 px) sits on top of the first tab and the toolbar corner. Paste field 213 x 112. No page-level horizontal scroll. Reader text column 234 px at 18 px. |
| 390 | Same pattern: overlay 332 px, toolbar 2 rows, controls 28 px, paste field 273 x 112, text column 304 px. |
| 768 | Desktop layout: fixed 340 px sidebar leaves a 428 px reader; toolbar wraps under the title (header block 185 px tall). Tab labels visible. |
| 1440 | 340 px sidebar, paste field 282 x 112, reader 1100 px. |

The two "Reading View" titles are real at 768 and above: one in `Index.tsx` (toolbar row, hidden under 768) and one inside `ReadingDisplay.tsx` (always shown). The sidebar opens on phones because `useIsMobile()` is false on first render and seeds `showSidebar`.

## 4. Colours and counters (tested, light theme)

- Empty instruction "Enter or upload text to begin": `rgba(129,115,101,0.6)`, 14 px, on `rgb(253,253,252)`; effective `rgb(179,170,161)`, contrast 2.25:1.
- Chart day labels: `#666` (recharts default, not a theme token), 10 px, opacity 1, on about `rgb(247,246,244)`; contrast 5.3:1. Will not adapt to dark or high-contrast themes (code).
- Off switch: track `rgb(233,231,226)`, opacity 1, thumb `rgb(248,246,242)`, on row `rgb(243,242,239)`; track-to-row 1.1:1, thumb-to-track 1.14:1.
- Stat numbers: orange 2.8:1, blue 3.5:1, green 3.2:1 at 18 px bold.

Counters:
- Words Read: adds the whole document's word count each time the number of paragraphs changes (load, paste, sample, session open). It measures words loaded, not words read. Sample added 70; a 2-paragraph paste added 16; typing inside a paragraph added nothing. 288 is a running total of such loads.
- Time Spent (0m): whole minutes between a document appearing and its paragraph count changing or the page closing normally, rounded; under 30 s is 0, and a reload loses the open interval (tested: still 0 after reload).
- N/500: today's (UTC date) words loaded against the daily goal; 500 is the preselected goal. It can read 0 while the total is higher when the total came from earlier UTC days.

## 5. Data leaving the device

| Action | Destination | Guest? | Evidence |
|---|---|---|---|
| Paste/type/sample | none | yes | tested: no request |
| File import | Cloud function `parse-document` (whole file) | yes | code; logs file name, size, IP |
| Scanned PDF OCR | Lovable AI Gateway, Gemini 2.5 Flash | account | code |
| URL / cloud-link import | function `extract-url`, which fetches the page | yes | code; logs target URL, IP |
| Translate | browser -> `translate.googleapis.com` (text in URL); fallback function `translate` -> same, then AI Gateway | yes | tested (stubbed); function logs first 50 characters |
| Define | `api.dictionaryapi.dev` (word); AI Gateway via `ai-text` when signed in | yes / account | code |
| Simplify | `ai-text` -> AI Gateway, Gemini 2.5 Flash | account | code; logs first 50 characters |
| Speech | `minimax-tts` -> MiniMax (signed in); browser voice otherwise | text chunk is posted even as guest | tested |
| Note dictation | browser speech recognition (may be vendor cloud) | yes | code |
| Analytics | `analytics_events`: event name, random session id, user agent; only two extension events exist | yes | code + 3 rows in database |
| Sync | `reading_sessions` (full text, notes, highlights) when signed in; local sessions auto-upload on sign-in | account | code |
| Share | `shared_readings` (text up to 50k, optional settings/notes) | account | code |
| Extension "Read selection" | selected text placed in the URL to clarityreader.app | yes | code |
| Fonts | jsDelivr (OpenDyslexic) | yes | tested |

Retention and deletion:
- Delete account removes sessions, shared readings, profile and the account. It does not touch `reading_sessions_backup`; the nightly job only upserts, so deleted or removed sessions stay in the backup indefinitely.
- No expiry on shared links, analytics or backups. No UI to delete a single shared link, although the privacy page says there is.
- Privacy page says local data is never uploaded and that sign-in is passwordless; file import, the guest speech post and password sign-in contradict this. Function logs hold 50-character excerpts, file names and URLs.
- Provider-side retention (Google, MiniMax, dictionaryapi.dev, AI Gateway) was not checked against their documentation.
- Tables are empty apart from 3 analytics rows; row-level security policies were read and match the code.

## 6. Installable app and extension

- Live site serves `manifest.webmanifest`, `sw.js`, `registerSW.js` and the extension zip (HTTP 200). Dev build registers no service worker. Install prompt, offline use and update behaviour were not exercised.
- Manifest text still says "no account" beside AI simplification.
- Extension (MV3, `activeTab` + `scripting`): three buttons opening `/app`, `/app?url=`, `/app?text=`. No link to the zip exists in the app. Not loaded in a browser.

## 7. Smallest plan by release

2A Entry and reader
- `Index.tsx`: start with the sidebar closed under 768; move the toggle off the first tab; drop the duplicate title; keep text in `sessionStorage` so reload does not lose it.
- `TextInput.tsx`: take its value from the page state so it survives tab switches.
- `OnboardingModal.tsx`, `InitialSetupModal.tsx`: Escape, focus trap, focus return; one step to reach the reader.
- `ReadingDisplay.tsx`: empty text at full muted colour; paragraph actions visible on touch; selection popup on touch; names on icon buttons.
- `useSpeech.ts`: skip the MiniMax post when signed out.
- `useKeyboardShortcuts.ts`: ignore Space on buttons.

2B Panels
- `Index.tsx`: tab names for icon-only tabs, tab roles.
- `ui/switch.tsx` or `index.css`: visible off-state border.
- `ReadingToolbar.tsx`: 44 px targets under 768, single row at 768.
- `Header.tsx`: fit 320.

2C Metrics
- `useReadingStats.ts`: count words actually passed (scroll/speech), time in seconds with visibility handling, local-date day key; migrate old totals unchanged under a "loaded" label.
- `ReadingStatsPanel.tsx`: theme-token chart labels, clearer captions.

3 Catalog (saved sessions)
- `useSessions.ts`, `SessionManager.tsx`: store and restore reading position per session, show all sessions, rename.

4 Sharing
- `ExportShare.tsx`: sign-in prompt for guests; list and delete own links. Optional expiry needs a migration.
- `delete-account` + backup job: purge backups; `Privacy.tsx` corrected; remove text excerpts from function logs.

6 Expanded discovery
- Extension: send selection without putting it in the URL, link the download from Help; manifest wording; analytics consent.

Preserved throughout: all `clearread-*` storage keys and their shapes, `?url=`/`?text=` entry, file/URL/cloud import functions, presets, speech, translation, dictionary, guest access to everything that is free today.

## 8. Regression tests, rollback, untested

Tests (bun test beside existing ones, plus one browser script per release at 320/390/768/1440):
- Existing 6 tests keep passing (paragraph ids, comment rebinding, backup access).
- 2A: text survives tab switch and reload; modal closes on Escape and returns focus; guest listen sends no request.
- 2B: every tab and popup button has a name; no control under 44 px on phones.
- 2C: stats counters given fixed inputs; old stored stats load unchanged.
- 3: position restored after save, reload, reopen.
- 4: guest share prompts sign-in; deleting an account leaves no backup rows.

Rollback: each release is its own set of commits and can be reverted from history; no stored key is renamed or removed, so reverting never strands data. Only release 4 (and optional expiry) changes the database; those migrations are additive.

Untested: signed-in flows (sync, share, simplify, OCR, MiniMax audio, account deletion), real file and URL imports, actual audio, real touch devices and screen readers, dark and high-contrast colours, offline and install on the live site, the extension in a browser, provider retention policies.
