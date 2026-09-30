# Codex 26.928.20755 (12246): bottom background

Candidate: 1.0.7 (23), renderer API 21.

The current Codex layout separates the bottom background into a gradient inside the scroll container and an opaque `bg-surface` decoration directly inside the footer. The footer is now a sibling of the scroll container. The existing bottom-gradient switch only removed the first layer.

The switch now clears both decorations while preserving the composer's own theme background. Footer discovery supports its new sibling position without moving DOM nodes, preserving inset and width controls. Legacy footer layouts remain supported.

Verification:

- Two regression cases (nested and sibling footer) failed before the fix; all 55 renderer tests pass after it.
- All 65 regular Rust tests and 4 opt-in live CDP tests pass; formatting and Clippy checks pass.
- Real Chromium: switching off changes the solid decoration from white to transparent and its separate gradient to `none`; the composer remains `rgba(250,247,240,0.76)` with its input connected. Switching on restores both decorations.
- A screenshot of the disabled state was visually inspected. Original saved appearance settings were reapplied after testing.

The local test ZIP is Developer ID signed but not notarized or installed automatically. No release is published for this candidate.
