# Lumen QA

## Verified baseline

G1 and G2 were approved on 2026-12-02 using a 1920×1080 headless GNOME Shell
51.0 session. The test package ran with a private D-Bus session, Wayland
display, test files, and a keyfile settings backend.

| Area                     | Observed result                                                                                                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session safety (R0)      | Stale edit mode cleared at enable. Thirty edit toggles and 20 enable/disable cycles passed. Virtual input exercised a drag, exit, and disable during a drag.                                                                                                                           |
| Layout (R1)              | Ten widgets added and reset without overlapping actor bounds. A repeated reset stayed in place. An immediate disable preserved a saved move and reset.                                                                                                                                 |
| Frames and themes (R2)   | Clock had a clipped card and native header spacing. Three sizes, light and dark themes, accent, tier, opacity, and radius changed in place.                                                                                                                                            |
| Widgets (R3)             | Eight supported widgets passed at minimum, default, and large sizes in both themes. System received live samples. Calendar navigation, keyboard input, Todo add and completion, Text file changes, Timer persistence, Photos image filtering, and the desktop no-battery state passed. |
| Cleanup (R3)             | All 20 repeated lifecycle cycles had stable actor counts and released the shared ticker.                                                                                                                                                                                               |
| Layout editor (R4)       | Virtual pointer and keyboard exercised drag, minimum-size resizing, commit on release, undo/redo, layout lock, nudge, Escape, Overview, and disable during a drag. A simulated unlock-dialog mode also closed the editor.                                                              |
| Preferences (R5)         | GNOME Extensions opened the packaged preferences. Live settings and creating a profile worked. Temporary files supplied to the chooser response exercised export, re-import, and the inline malformed-file error on disk.                                                              |
| Automated release checks | Typecheck, lint, format, and all 30 test files passed. The archive was verified against the build output and passed a ZIP integrity check.                                                                                                                                             |

The public screenshots are in [website/assets](../website/assets/). Session
logs from the local run are generated under `build/` and should stay untracked.
The isolated Shell reported an unavailable system wallpaper and accessibility
services during some runs.

## Remaining coverage

- GNOME Shell 48, 49, and 50.
- A physical laptop battery with changing charge state and time estimates.
- Live monitor resizing from 4K to 1080p and physical lock/unlock.
- Manual navigation of the native file chooser and portal.
- Original crash reproduction or backtrace. See [the crash record](spikes/edit-crash.md).

## Repeat the checks

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run verify-pack
```

Run `make nested` for interactive Shell checks. It stages Lumen and its schema
under a temporary profile in `build/` and prints `Nested profile`. Leave it
running and watch its terminal for warnings and errors. In another terminal,
use the printed path to address the nested session:

```sh
profile=/path/printed/by/make-nested
nested() {
    env DBUS_SESSION_BUS_ADDRESS="$(cat "$profile/bus")" \
        XDG_CONFIG_HOME="$profile/config" XDG_DATA_HOME="$profile/data" \
        GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local "$@"
}
uuid=gaurav7902@thegorav.xyz
schema=org.gnome.shell.extensions.lumen
schema_dir="$profile/data/gnome-shell/extensions/$uuid/schemas"
nested gnome-extensions list
```

### Session and layout

1. With Lumen disabled, set `edit-mode` to `true` in the nested profile, then
   enable it and confirm the toolbar stays closed.

    ```sh
    nested gsettings --schemadir "$schema_dir" set "$schema" edit-mode true
    nested gnome-extensions enable "$uuid"
    nested gsettings --schemadir "$schema_dir" get "$schema" edit-mode
    ```

2. Toggle Arrange Widgets 30 times, including quick open/close cycles. Look
   for Clutter allocation warnings. Enable and disable Lumen 20 times and
   check for duplicate indicators, keybindings, widget actors, or timers.
3. Add each offered widget, add two more instances, and run Reset layout.
   At 1920×1080 or larger, check that widgets do not overlap and a second
   reset gives the same positions. Record a screenshot. If possible, resize
   from 4K to 1080p and check actor bounds.
4. Drag a grip and resize a corner. Check Undo, Redo, Revert, and Cancel.
   Verify locked widgets cannot move, motion stays in memory, and a release
   persists. Disable and re-enable immediately after a release to check the
   saved layout.
5. Press Escape, open Overview, lock the screen, and disable Lumen during a
   drag in separate runs. Confirm the editor exits and the pointer works.

### Widgets and preferences

1. Inspect all eight offered widgets at minimum, default, and larger sizes in
   each theme. Switch desktop accent and adjust Lumen’s tier, opacity, and
   radius with the widgets open.
2. Use temporary files and folders. Edit a watched note, add and complete a
   Todo task, and check that Photos lists image names. Test the no-file,
   no-photo, and no-battery states. Check CPU, memory, and network readings.
3. Navigate Calendar and return to Today. Start Timer, disable/re-enable
   Lumen, and check the countdown before testing Pause and Reset.
4. Open Preferences through GNOME Extensions. Create and switch profiles and
   change a widget setting while Lumen is active. Export the profiles through
   the file chooser, then import the export. Import malformed JSON and verify
   the current profiles remain present and an inline error appears.

### GitHub Pages

Build with `npm run site:build` and serve `build/site/` over HTTP. Check the
page under a project subpath, dark and light previews, narrow-screen layout,
and the ZIP download. See [README](../README.md#github-pages) for deployment.
