# Project rules

- Reading paragraph IDs must be deterministic by content and position, and legacy session annotations must be rebound on load; comments must survive session reloads and text-input reprocessing.
- Account settings use Cloud Auth's email/password update and reauthentication APIs; never store credentials in application data.
- Whole-app backup settings use narrowly scoped database functions that validate administrator roles and schedule parameters server-side; users cannot edit role assignments or arbitrary jobs.
- Unsaved drafts use tab-scoped sessionStorage, separate from durable saved sessions, to survive reload without creating a cloud copy.
- Optional usage analytics require explicit consent and respect DNT/GPC, to avoid sending identifiers by default.
- Extension selection handoff uses extension messaging and origin-scoped script injection, never URL text, to keep selected content out of address logs.
- The reader's open document is state separate from the typed draft (both tab-scoped); opening a sample, file, link or saved reading never writes to the draft, so no input path can discard it.
