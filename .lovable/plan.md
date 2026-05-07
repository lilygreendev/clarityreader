
## Replace "Hide Settings" with a sidebar collapse chevron

### Problem
The header bar is cluttered with: Logo, Translate dropdown, Help button, "Hide Settings" button, and Sign in. The "Hide Settings" button takes significant space with its text label and gear icon.

### Solution
1. **Remove** the `showSettings` / `onToggleSettings` props and the Settings toggle button from `Header.tsx`.
2. **Add a collapse chevron** on the edge of the sidebar in `Index.tsx` — a small button with `ChevronLeft` (when open) / `ChevronRight` (when closed) positioned at the border between the sidebar and the reading area. This replaces the current floating `PanelLeft` button that only appears when the sidebar is hidden.
3. The chevron will always be visible (not just when sidebar is closed), sitting on the sidebar's right edge as a slim toggle strip or circular button.

### Files changed
- `src/components/Header.tsx` — Remove the Settings toggle button and its props (`showSettings`, `onToggleSettings`)
- `src/pages/Index.tsx` — Replace the existing "sidebar toggle when closed" floating button with an always-visible chevron at the sidebar edge. Remove the `showSettings`/`onToggleSettings` props from the `<Header>` call.
