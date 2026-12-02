# GNOME Shell compatibility

## Runtime coverage

`metadata.json` targets GNOME Shell 48, 49, 50, and 51. The documented
runtime checks used GNOME Shell 51.0 on an isolated Wayland display. See
[QA](qa.md) for the complete record and remaining hardware and version checks.

## Canvas

The desktop canvas is attached through `Main.layoutManager._backgroundGroup`
in `src/core/canvas.ts`. This private hook is checked before attaching. If the
group is unavailable, startup logs the failure and rolls back.

The installed GNOME Shell 51 `ui/layout.js` resource confirms the background
group, the `monitors-changed` signal, and the work-area lookup
`getWorkAreaForMonitor(primaryIndex)`. The canvas falls back to the primary
monitor bounds when that lookup is unavailable. The simulated display
exercised layout at 1920×1080. Live monitor changes remain to be checked.

## St stylesheet properties

Lumen uses solid or translucent background colors, border widths and colors,
pixel border radii, box shadows, padding and margins, pixel widths and
heights (including minimums), and text color, alignment, family, size and
weight. Use comma-separated `rgb()` / `rgba()` colors or hexadecimal colors.
See the upstream theme parser and shell stylesheet.
[St parser, GNOME Shell 48](https://github.com/GNOME/gnome-shell/blob/48.0/src/st/st-theme-node.c) ·
[St parser, GNOME Shell 51](https://github.com/GNOME/gnome-shell/blob/51.0/src/st/st-theme-node.c) ·
[Shell styles, GNOME Shell 51](https://github.com/GNOME/gnome-shell/tree/51.0/data/theme/gnome-shell-sass)

`St.BoxLayout` reads the theme length `spacing`. Actor properties control
opacity and clipping. The CSS checks reject flex and grid declarations,
`display`, gaps, percentage radii, standalone `border-style`, CSS opacity,
and slash-separated RGB colors. Other properties are unverified unless
listed here.
[St.BoxLayout source](https://github.com/GNOME/gnome-shell/blob/51.0/src/st/st-box-layout.c)
