

## Plan

This plan has two parts: (A) build a Remotion trailer video for Clarity Reader, and (B) replace the Help button's direct tour trigger with a popup offering "Start Tutorial" or "Video Tutorials."

---

### Part A — Remotion "Full Overview" Trailer (~45s, 1920x1080, 30fps)

**Creative direction:**
- Warm, accessible aesthetic matching Clarity Reader's brand — cream backgrounds (`#F5F0E8`), warm orange primary (`#D4762C`), blue accent (`#4A90D9`), dark text (`#3D3024`)
- Font: Lexend (matching the app) via `@remotion/google-fonts/Lexend`
- Motion style: Cinematic Minimal — smooth springs, clean reveals, generous whitespace
- 6 scenes with `TransitionSeries` wipe/fade transitions

**Scenes (1350 total frames = 45s at 30fps):**
1. **Hero/Logo** (180f) — "Clarity Reader" title with BookOpen icon, tagline fades in
2. **Text Input** (180f) — Simulated text paste animation, file upload icon, URL import
3. **Reading Modes** (210f) — Side-by-side comparison of Dyslexia/ADHD/Low Vision presets with labels
4. **Text-to-Speech** (210f) — Waveform-style animation, voice selector UI mockup, playback controls
5. **Smart Tools** (210f) — Selection popup (translate/simplify/define), dictionary, flashcards
6. **Closing** (210f) — "Read with clarity." tagline, subtle call to action

**Files created:**
- `remotion/` — full Remotion project (src/Root.tsx, src/MainVideo.tsx, src/scenes/Scene1-6.tsx, scripts/render-remotion.mjs)
- Output: `/mnt/documents/clarity-reader-trailer.mp4`

---

### Part B — Help Button Popup + Video Tutorials Dialog

**1. New `HelpMenu` component** (`src/components/HelpMenu.tsx`)
- A Dialog triggered by the Help button in the Header
- Two options: "Start Interactive Tutorial" (triggers the guided tour) and "Watch Video Tutorials" (opens the video tutorials dialog)

**2. New `VideoTutorials` component** (`src/components/VideoTutorials.tsx`)
- A Dialog showing a grid/list of tutorial videos
- Each video card has a title, description, thumbnail placeholder, and duration
- Initial entries: the Remotion trailer + placeholder slots for future uploads
- Videos stored as a simple array constant (easy to add more later)
- Clicking a card opens the video in a player (HTML5 `<video>` element in a modal)

**3. Header changes** (`src/components/Header.tsx`)
- Replace `onClick={onStartTour}` with opening the HelpMenu dialog
- Update props: `onStartTour` becomes `onStartTour` + new `onShowVideoTutorials` or handle internally

**4. Index.tsx changes**
- Add state for help menu visibility
- Pass through the new callbacks

**Files modified:** `Header.tsx`, `Index.tsx`
**Files created:** `HelpMenu.tsx`, `VideoTutorials.tsx`

