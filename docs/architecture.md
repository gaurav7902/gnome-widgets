# Lumen architecture

Lumen has two runtime processes. The GNOME Shell extension owns desktop actors
and shared services. The Libadwaita preferences process reads and writes
configuration through GSettings. Both can use pure code and widget manifests.

## Extension runtime

- `src/extension.ts` coordinates enable and disable. It resets session edit
  state, starts the canvas, theme, runtime and indicator, then binds the
  keyboard shortcut.
- `src/core/canvas.ts` attaches to a guarded Shell background group and
  positions actors inside the active work area.
- `src/core/runtime.ts` reconciles the active profile with current widgets.
  `src/lib/layout.ts`, `src/lib/arrange.ts` and `src/lib/widget-layout.ts`
  handle pure geometry and size classes.
- `src/core/store.ts` validates profiles and debounces writes. Own settings
  notifications skip reconciliation. A pending save flushes on teardown.
- `src/core/edit-integration.ts` connects the controller to the toolbar and
  overlays. Drag and resize update the preview in memory. Releasing the
  pointer commits the layout. Gesture capture is scoped to the gesture.

## Themes, widgets and services

The theme service reads extension settings and supported desktop preferences,
then refreshes existing frames. `src/ui/widget-frame.ts` provides a clipped
card with a header, icon and body. Widget factories receive context with the
configuration, theme, shared ticker and a `saveConfig` callback. Instances
can receive a size class and service updates.

`src/core/widget-sources.ts` binds widgets to system metrics, file contents,
photos and UPower. It releases subscriptions when a widget disappears and
rebinds file and photo sources when their configuration changes. Clock, Timer
and system metrics share the ticker. File reads, monitor refreshes, photo
enumeration and UPower calls are asynchronous.

Widget manifests stay pure. `src/lib/` contains the testable algorithms and
view models. No module in either location loads Shell or preference actors.

## Preferences

`src/prefs.ts` opens the General, Appearance, and Widgets pages. The
preferences editor batches changes after reading the latest configuration so
unrelated edits from Shell are preserved. Profiles share the existing
`profiles-json` schema. Exports are JSON files. Imports validate before
replacing the current profiles.

## Website

`website/` is buildless HTML, CSS, and JavaScript. Its CSS is independent of
the extension stylesheet in `styles/`. The Pages build produces a standalone
directory with a verified extension ZIP in `downloads/`.
