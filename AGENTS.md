# Project rules

- Reading paragraph IDs must be deterministic by content and position, and legacy session annotations must be rebound on load; comments must survive session reloads and text-input reprocessing.
- Account settings use Cloud Auth's email/password update and reauthentication APIs; never store credentials in application data.
- Whole-app backup settings use narrowly scoped database functions that validate administrator roles and schedule parameters server-side; users cannot edit role assignments or arbitrary jobs.- Unsaved drafts use tab-scoped sessionStorage, separate from durable saved sessions, to survive reload without creating a cloud copy.
- Optional usage analytics require explicit consent and respect DNT/GPC, to avoid sending identifiers by default.
- Extension selection handoff uses extension messaging and origin-scoped script injection, never URL text, to keep selected content out of address logs.
- Catalog text is read only through the catalog module's loader, which refuses withdrawn records and any edition without rights evidence and a display permission; UI never reads edition text directly, so external-only records cannot reach the reader, cache or sharing.
- Passage links are built and read only by the passage module from catalog edition and paragraph IDs; no component assembles a /read address or puts text, notes or queries in one, so private documents cannot be linked.
