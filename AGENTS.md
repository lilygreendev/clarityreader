# Project rules

- Reading paragraph IDs must be deterministic by content and position, and legacy session annotations must be rebound on load; comments must survive session reloads and text-input reprocessing.
- Account settings use Cloud Auth's email/password update and reauthentication APIs; never store credentials in application data.
- Whole-app backup settings use narrowly scoped database functions that validate administrator roles and schedule parameters server-side; users cannot edit role assignments or arbitrary jobs.- Unsaved drafts use tab-scoped sessionStorage, separate from durable saved sessions, to survive reload without creating a cloud copy.
- Optional usage analytics require explicit consent and respect DNT/GPC, to avoid sending identifiers by default.
- Extension selection handoff uses extension messaging and origin-scoped script injection, never URL text, to keep selected content out of address logs.
- Catalog text is read only through the catalog module's loader, which refuses withdrawn records and any edition without rights evidence and a display permission; UI never reads edition text directly, so external-only records cannot reach the reader, cache or sharing.
- Passage links are built and read only by the passage module from catalog edition and paragraph IDs; no component assembles a /read address or puts text, notes or queries in one, so private documents cannot be linked.
- Browser storage is read and written only through `src/lib/safeStorage.ts` (memory fallback when blocked or full); never touch `localStorage`/`sessionStorage` directly, so a refused write cannot blank the app.
- Speech goes through `getSynth()` in `useSpeech.ts`, which returns null when the browser has no speech engine; never dereference `window.speechSynthesis` directly.
- PDFs and .txt files are read in the browser (`src/lib/pdfText.ts`, pdfjs-dist legacy build, worker imported with `?url`); only DOCX, EPUB and scans that need text recognition are sent to `parse-document`, to keep documents on the device where possible.
