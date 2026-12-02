# Lumen implementation plan

Lumen ships desktop widgets and a native preferences app for GNOME Shell.
The metadata targets 48–51. The current runtime baseline is an isolated
1920×1080 GNOME Shell 51 session. Keep target versions and tested versions
distinct in release notes, documentation, and the website.

## Delivered milestones

| Milestone | Delivered work                                                                                     | Verification                                                                                                                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R0        | Session-only edit mode, startup rollback, scoped gesture handlers, and safe teardown               | Stale edit mode cleared, 30 edit toggles passed, and disable during a drag passed. The original reported crashes remain unconfirmed.                                                               |
| R1        | Nonoverlapping reset and add layouts, manifest size defaults, clamping, and debounced persistence  | Ten-widget add/reset and 20 enable/disable cycles passed. Immediate disable preserved a saved layout.                                                                                              |
| R2        | St CSS guards, clipped and themed frames, and responsive Clock sizing                              | Verified frame clipping, header spacing, live theme/accent updates, surface settings, and three Clock sizes.                                                                                       |
| R3        | Clock, System, Calendar, Battery, Todo, Text, Timer, and Photos on shared frames and services      | All eight passed minimum, default, and large allocations in light and dark on Shell 51. Live data and persistence paths were exercised. Weather and Media remain experimental and absent from Add. |
| R4        | Editor overlays, eight resize handles, undo/redo, locking, and keyboard control                    | Native pointer tests passed. Escape, Overview, and a simulated lock-mode transition closed the editor.                                                                                             |
| R5        | General, Appearance, and Widgets preferences, profiles, JSON import/export, and verified packaging | The packaged preferences opened in GNOME Extensions. Live settings and profile creation passed. Fixture-backed chooser responses exercised export, import, and malformed JSON.                     |

The maintainer approved **G1** for R0/R1 and **G2** for the tested R2/R3
baseline on **2026-12-02**. The test results, runbooks, and remaining coverage
are in [QA](docs/qa.md). The archived v1 plan referenced by the previous
milestones was unavailable. R5 followed the current scope and QA checklist.

## Published feature scope

- **Clock** has local time and world clocks with optional seconds and date.
- **System** has CPU, memory and network metrics plus numeric and graph views.
- **Calendar** has month navigation, week start, and optional week numbers.
- **Battery** uses UPower and handles an absent battery.
- **Todo** reads, adds, and completes tasks in a watched todo.txt file.
- **Text** displays inline text or follows a file.
- **Timer** restores its countdown state after reload.
- **Photos** lists recent image filenames from configured folders.

Weather and Media retain placeholders for existing profiles. Enable them in
Add only after their data sources and teardown have been implemented and
tested in an isolated Shell.

## Follow-up verification

1. Run the lifecycle, layout and widget checks on GNOME Shell 48, 49, and 50.
2. Test a physical laptop on battery, AC power, and full charge. Record
   percent, state, and the time estimate when reported by UPower.
3. Exercise live monitor resizing from 4K to 1080p, physical lock and unlock,
   and manual file selection for profile import and export.
4. If the original Shell crash recurs, keep the relevant journal excerpt or
   backtrace in [the crash record](docs/spikes/edit-crash.md).

## GitHub Pages and packaging

The [website source](website/) showcases the shipped widgets using actual
nested-session screenshots. `npm run site:build` verifies the extension
archive and stages the site and download in `build/site/`. The
[Pages workflow](.github/workflows/pages.yml) publishes that directory from
`main` once GitHub Pages is configured to use GitHub Actions.

Update public feature claims and screenshots when release behavior changes.
See the [README](README.md#github-pages) for preview and publishing steps.
