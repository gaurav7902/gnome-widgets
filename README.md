# Lumen

Theme-aware desktop widgets for GNOME Shell.

Lumen is a TypeScript extension for GNOME Shell 48–51. It provides themed
desktop widgets, a layout editor, and native Libadwaita preferences. The
current runtime baseline uses GNOME Shell 51 in an isolated session.

See the [website source](website/) for screenshots and an installation guide,
or build the [GitHub Pages preview](#github-pages).

## Current project status

### Known issues

- Widget interactions can fail when Lumen and Desktop Icons NG (DING) are
  both enabled.
- The space reserved for a widget in the layout can differ from the space it
  actually covers on the desktop.

### Planned Todo improvements

- Move completed tasks to a separate completed section to keep active tasks in
  focus. Keep completed tasks until the user explicitly removes them.
- Add Edit and Remove buttons directly to each task row.

Contributors are welcome to help with any of these items. Open an issue to
discuss what you’d like to work on, or submit a pull request. See the
[development setup](#development-setup) to get started.

## Widgets

- **Clock** displays time, optional seconds and date, or configured world clocks.
- **System** shows CPU, memory, and network readings as numbers, rings, bars, or sparklines.
- **Calendar** shows the current month with navigation, week-start selection, and optional week numbers.
- **Battery** shows system battery status from UPower and handles desktops without a battery.
- **Todo** reads and updates todo.txt files with live monitoring.
- **Text** displays inline text or follows a text file.
- **Timer** runs a countdown and restores it after the extension reloads.
- **Photos** lists recent image filenames from selected folders.

Weather and Media are experimental and hidden from the Add menu. Existing
instances show their availability state.

## Requirements

- GNOME Shell 48, 49, 50, or 51 (declared in `metadata.json`)
- Node.js 20 or newer
- npm
- TypeScript toolchain dependencies (`npm install`)
- `glib-compile-schemas` and `gnome-extensions` for building and packaging
- GJS and GNOME Shell for isolated runtime tests
- `dbus-run-session` for `make nested`

## Development setup

```bash
git clone https://github.com/gaurav7902/gnome-widgets.git
cd gnome-widgets
npm ci
```

Run the complete local checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run pack
npm run verify-pack
```

The package is compiled to:

```text
build/gaurav7902@thegorav.xyz.shell-extension.zip
```

## Installing locally

Use `make nested` and the [QA checklist](docs/qa.md) before enabling Lumen in
your desktop session.

Build, package, and install the extension bundle with:

```bash
npm run install-local
```

Enable the extension:

```bash
gnome-extensions enable gaurav7902@thegorav.xyz
```

## Development commands

| Command              | Purpose                                                                 |
| -------------------- | ----------------------------------------------------------------------- |
| `npm run build`      | Compile TypeScript, copy metadata and schemas, and build the stylesheet |
| `npm run typecheck`  | Run strict TypeScript checking without emitting files                   |
| `npm run lint`       | Run ESLint and Stylelint                                                |
| `npm run format`     | Format project files with Prettier                                      |
| `npm test`           | Run the test harness                                                    |
| `npm run pack`       | Create a GNOME Shell extension ZIP                                      |
| `npm run site:build` | Build the website and its verified download in `build/site/`            |
| `npm run nested`     | Build and launch a nested GNOME Shell with an isolated Lumen profile    |
| `npm run logs`       | Follow GNOME Shell logs filtered to this extension                      |

## Project structure

```text
src/extension.ts       Thin GNOME Shell entrypoint
src/prefs.ts           Thin Libadwaita preferences entrypoint
src/lib/               Pure logic and testable modules
src/core/              Shell-only runtime services and edit mode
src/services/          Shared ref-counted data services
src/ui/                Reusable shell UI components
src/widgets/           Widget manifests and implementations
schemas/               GSettings schemas
scripts/               Build and test scripts
styles/                St CSS source files
website/               GitHub Pages source
docs/architecture.md   Architecture documentation
docs/qa.md             Manual QA procedures
```

The implementation scope and milestone acceptance criteria are maintained in
[implementationPlan.md](./implementationPlan.md). Agent and contribution
workflow rules are in [AGENTS.md](./AGENTS.md).

## GitHub Pages

Preview the site and its download locally:

```bash
npm ci
npm run site:build
python3 -m http.server --bind 127.0.0.1 --directory build/site 8000
```

Open `http://127.0.0.1:8000/`. The Pages build includes a ZIP built and
verified from the same checkout. Generated site output stays in `build/`.

In the GitHub repository, select **Settings → Pages → Source → GitHub
Actions**. The [Pages workflow](.github/workflows/pages.yml) runs on pushes
to `main` and can also be run manually from the Actions tab. GitHub shows the
deployed URL in **Settings → Pages** after a successful run.
[GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Manual QA

Follow [docs/qa.md](./docs/qa.md) to verify lifecycle cleanup, theme switching, layout persistence, and widget behavior.

## Licence

This project is licensed under the MIT licence.
