# Project rules

- Reading paragraph IDs must be deterministic by content and position, and legacy session annotations must be rebound on load; comments must survive session reloads and text-input reprocessing.
- Account settings use Cloud Auth's email/password update and reauthentication APIs; never store credentials in application data.
- Whole-app backup settings use narrowly scoped database functions that validate administrator roles and schedule parameters server-side; users cannot edit role assignments or arbitrary jobs.