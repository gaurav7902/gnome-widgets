# AGENTS.md — Lumen

Lumen is a TypeScript GNOME Shell extension with a separate Libadwaita
preferences process. The [implementation plan](implementationPlan.md) records
shipped scope, verification evidence, and open work. G1 and G2 were approved
on 2026-12-02 based on isolated GNOME Shell 51 testing.

## Working in this repository

- Keep changes scoped to the request. Preserve the extension UUID, schema
  name, settings keys and types, and profiles JSON format unless the task
  explicitly requires a compatible migration.
- Start with the relevant tests and the files that own the behavior. Add
  regression coverage for layout, persistence, parsers, and other pure logic.
- Treat a green build as compilation and packaging evidence. Verify native
  behavior in an isolated or nested Shell before trying it on the desktop.
  Record exact versions, steps, and gaps in [QA](docs/qa.md).
- Use existing components and services. Keep generated output, local logs,
  build artifacts, test profiles, and credentials out of Git. Leave
  `inspo-repos/` untouched and check licenses before borrowing assets or code.

## Runtime and preferences boundaries

| Path                            | Responsibility                                                   |
| ------------------------------- | ---------------------------------------------------------------- |
| `src/lib/`                      | Pure layout, normalization, parsers and view models              |
| `src/core/`                     | Shell runtime, canvas, configuration store, themes and edit mode |
| `src/services/`                 | Asynchronous data sources and file monitoring                    |
| `src/ui/` and `src/widgets/`    | Shell actors and widgets                                         |
| `src/prefs/` and `src/prefs.ts` | GTK/Libadwaita preferences process                               |
| `styles/`                       | St CSS loaded by GNOME Shell                                     |
| `website/`                      | Static GitHub Pages source and curated project screenshots       |

Keep `src/lib/` and widget manifests free of GI, Shell and preferences
imports. The preferences process may read manifests and pure logic. It must
not load Shell resources or instantiate widget actors.

## Shell safety

- Check native signal and GSettings names against the GIR, Shell source or
  schema before using them. An invalid GSettings key can abort GNOME Shell.
- Keep edit mode session-only. Reset it before runtime startup and after
  teardown. Make enable and disable safe during partial initialization.
- Use the lifecycle helpers in `src/core/lifecycle.ts`. Release widget
  subscriptions, timers, actors and signal handlers. Guard asynchronous
  callbacks against cancellation or destruction before touching actors.
- Route edit input through overlays. Scope stage capture to the active drag
  or resize. Motion previews locally and release commits the debounced
  settings write. Treat own profile writes as already applied.
- Use asynchronous I/O and shared services. Keep settings reads out of
  repaint handlers, dispose Cairo contexts, and validate settings and
  external data before displaying or writing them.
- Use `createWidgetFrame` for widget roots. Use palette tokens, clipping, and
  St properties documented in [compatibility notes](docs/compat.md).
  Keep website CSS separate from St CSS.
- Keep private Shell APIs behind guarded boundaries. The desktop background
  group belongs in `src/core/canvas.ts`.

## Verification

For extension changes, run the checks that cover the change. The release
checks are:

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run verify-pack
```

Use `make nested` for interactive QA. Report the actual results with any
remaining coverage. Keep hypothetical crash causes separate from observed
failures.

For GitHub Pages changes, use `npm run site:build` and preview `build/site/`
over HTTP. Check relative URLs under a project path and verify that the
download opens as a ZIP. Use only screenshots cleared for public viewing.
Pages publishes through the repository workflow when GitHub Pages is enabled.
