# Codex UI compatibility — 2026-09-29

Target: running Codex **26.924.22138 (11645)**, confirmed by its updater and `app.asar/package.json`. The bundle's `Info.plist` still reports 26.917.71314 (10954); do not use that stale value to identify the renderer.

Renderer API: **17**. Existing installations need the rebuilt executable for this adaptation to survive reconnects.

## Changes

- Discover the transcript through `data-thread-user-message-navigation-content` and the new `--thread-body-max-width` wrapper, retaining the old selectors.
- Apply home composer width to its outer wrapper and observe replacement transcript containers.
- Theme new `data-content-search-unit-key` message units once, recognize newly added units, and exclude secondary conversations.
- Support bottom gradient wrappers that no longer carry `aria-hidden`.
- Theme floating summary panels without subtracting their width from the main conversation.
- Discover the titlebar outside `main`, preserving the protection for overlapping right-side tabs. The new title text is already natively transparent.

## Verification

- Renderer: 49 tests passed, including 9 new regressions verified failing before the fixes.
- Rust: 59 regular tests passed; all 4 opt-in live CDP tests passed. Formatting and Clippy checks passed.
- Runtime size: 27,043 bytes; no polling intervals.
- Live home: outer widths of 700px and 1100px; inner composer receives no duplicate maximum width.
- Live conversation: transcript and footer widths both equal 700px / 1100px; horizontal center difference is 0px. Composer remains connected; message and summary theme markers are present.
- Live cleanup: no theme style or part markers remain, and the transcript's inline maximum width is restored. Persisted appearance settings were reapplied after the checks.

These live checks cover the current home and conversation windows. Secondary conversation isolation is covered by DOM regression tests; a complete manual test of every panel and theme has not been performed.

## 1.0.4 follow-up: page background and summary surfaces

Renderer API 18 adds `background.useNativePageBackground` (default true). The native customization editor exposes “使用 Codex 默认浅灰底” beside the background image controls. Turning it off makes the native `data-app-shell-page-surface` backgrounds transparent; turning it back on, disabling the theme, or disconnecting restores the original paint. Save/reopen and reset behavior are covered by the model/store checks.

Summary section headers and their background pseudo-elements now show the same theme surface as the rest of the summary panel, instead of alternating native white bands. Button states remain native.

Cached inactive pages are excluded when selecting the main surface, and the shared frame is observed for page activation changes. Native CDP discovery accepts the exact main URL even when the window title is a chat title.

Verification: 52 renderer tests, 62 Rust tests, all 4 opt-in live CDP tests, formatting, Clippy, and release build passed. Live checks with four cached pages confirmed exactly one visible main is themed across switching to another conversation and back. Frame background changed from native 85% gray to transparent and restored correctly; visible summary header and `::before` backgrounds were transparent. The result was inspected in a captured screenshot. Saved user settings were not changed.

Manual candidate: `dist/CodexSkinLite-1.0.4-test-macos-arm64.zip` (bundle 1.0.4, build 20), Developer ID signed; signature and ZIP integrity verified. Not notarized and not installed automatically.

## 1.0.5 follow-up: left chat sidebar background

Renderer API 19 adds `background.useNativeSidebarBackground` (default true), exposed as “保留左侧聊天栏底色”. The independent switch clears only the left chat panel and its native `::after` background, including theme paint. It preserves the blur, row interaction states, and right summary panel. The override uses the existing theme cascade layer so package `!important` backgrounds cannot mask it.

Live Chromium checks confirmed both backgrounds changed from `rgba(250,247,240,0.68)` to transparent while the summary color and 20px blur remained unchanged; re-enabling restored the original values. Happy-dom does not apply cascade layers, so the unit test checks conditional rule emission and scope; actual paint is checked through CDP. Model/store checks cover the default, saved choice, and reset wiring.

Manual candidate: `dist/CodexSkinLite-1.0.5-test-macos-arm64.zip` (bundle 1.0.5, build 21). Developer ID signed, not notarized; user installs manually.

## 1.0.6 follow-up: inner sidebar paint and immediate appearance controls

The previous sidebar check missed `.sidebar-navigation`, which independently paints a 65% white background. API 20 clears that scoped inner background together with the outer sidebar and `::after` when the sidebar option is off. Row selection and hover paints are untouched.

All four background switches now live in the main settings window's Appearance section. `SetBackgroundOption` applies and saves only the selected option for the selected theme. Offline/suspended changes save without reconnecting. Other customization fields still require Preview/Save; their stale drafts cannot overwrite the independently saved switches.

Live verification used the real Controller, ThemeStore, NativeRuntime, and current Codex window. Enabling the sidebar option restored the original outer and 65% inner backgrounds. Disabling it persisted false and produced transparent backgrounds for outer, `::after`, and `.sidebar-navigation`. The original saved customization was restored and compared after verification. Controller regressions cover save/apply, isolation from unsaved drafts, failure rollback, and theme separation.

Manual candidate: `dist/CodexSkinLite-1.0.6-test-macos-arm64.zip` (bundle 1.0.6, build 22). Developer ID signed, not notarized; user installs manually.
