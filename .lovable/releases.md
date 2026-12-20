# Reader release rollback and verification

Each release keeps the existing saved-session and settings storage formats. New draft state is only in clearread-draft tab storage; new encounter/time fields are optional additions to the existing stats object. Legacy counters are not reinterpreted or erased. To roll back code, restore the relevant files from the pre-release commit, then publish that revision. Reverting does not discard saved sessions.

The backup-delete migrations add a trigger/function and orphan cleanup to the existing nightly job without changing its time. Rollback, if necessary, is a new migration removing the trigger/function and restoring the old job command; do not modify recorded migration history. Keep the trigger enabled while account-deletion backup cleanup is relied on. It does not delete extant backups during installation.

Verified: eleven unit tests; guest entry/draft tool switching/reload at 320, 390, 768, 1440; local note save/session restoration and long-document position recovery; translation/original with a synthetic service response; guest speech sends no MiniMax request; guest sharing prompts sign-in. No personal text was used and no test signed into a provider.

Not verified: live signed-in sync/sharing/deletion, real AI/OCR/audio, provider retention policies, actual browser-extension installation and optional permission, published offline/install/update behaviour. The extension archive includes all six source files, including its new background worker.
