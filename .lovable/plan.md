## Current State

The browser TTS voice dropdown uses a **hardcoded list** of 6 generic voice names (`VOICE_OPTIONS` in `types/reading.ts`). Meanwhile, the `useSpeech` hook already detects all actual system voices via `speechSynthesis.getVoices()` and stores them in a `voices` state — but this list is never exposed to the settings UI.

So yes, macOS Enhanced/Premium voices (Samantha Enhanced, Allison Enhanced, Tom Enhanced, Zoe Premium, Siri voices) are already accessible through the Web Speech API — they just aren't shown in the dropdown.

## Plan

### 1. Replace hardcoded voice list with dynamic system voices

- Remove the static `VOICE_OPTIONS` from `types/reading.ts`
- Pass the dynamically-loaded `voices` array from `useSpeech` hook through to `SettingsPanel`
- Update the browser voice `<Select>` dropdown to show actual system voices by name
- Group/sort voices: show Enhanced/Premium voices first, then standard voices
- Display voice quality indicators (e.g., "Enhanced", "Premium") as badges

### 2. Wire up voice list from Index → SettingsPanel

- Expose `voices` from `useSpeech` via `ReadingDisplay` ref (similar to how `isLoading` is exposed)
- Pass `browserVoices` prop to `SettingsPanel`
- Update `SettingsPanel` props interface

### 3. Update voice selection logic

- Store voice selection by `voice.name` (which is stable per OS)
- Keep the existing `getVoiceForUtterance` matching logic (already matches by `name.includes()`)

### Files to modify

- `src/types/reading.ts` — remove `VOICE_OPTIONS`
- `src/hooks/useSpeech.ts` — ensure `voices` is returned from the hook
- `src/components/ReadingDisplay.tsx` — expose `voices` via ref
- `src/pages/Index.tsx` — pass voices to SettingsPanel
- `src/components/SettingsPanel.tsx` — render dynamic voice list with quality badges