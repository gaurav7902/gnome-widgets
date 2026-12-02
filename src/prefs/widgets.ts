import {widgetDefinitions} from "../widgets/index.js";
import type {WidgetInstanceConfig} from "../lib/config.js";
import {
    normalizeSystemConfig,
    type SystemMetric,
    type SystemView,
} from "../lib/system.js";
import {normalizeCalendarConfig} from "../lib/calendar-view.js";
import {
    action,
    addSuffix,
    Adw,
    choice,
    chooseFile,
    entry,
    Gtk,
    number,
    toggle,
    type Page,
    type Group,
    type PreferencesWindow,
} from "./toolkit.js";
import type {PreferencesEditor} from "./editor.js";

const text = (value: unknown, fallback = ""): string =>
    typeof value === "string" ? value : fallback;
const numeric = (value: unknown, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;

export function widgetGroups(
    page: Page,
    window: PreferencesWindow,
    editor: PreferencesEditor,
    profile: string,
    widgets: readonly WidgetInstanceConfig[],
): Group[] {
    if (!widgets.length) {
        const empty = new Adw.PreferencesGroup({
            title: "No widgets",
            description:
                "Use the Lumen panel menu to add widgets to this profile.",
        });
        page.add(empty);
        return [empty];
    }

    return widgets.map((widget) => {
        const manifest = widgetDefinitions.find(
            (item) => item.manifest.type === widget.type,
        )?.manifest;
        const group = new Adw.PreferencesGroup({
            title: manifest?.label ?? widget.type,
            description: widget.id,
        });
        page.add(group);
        const change = (
            mutate: (current: WidgetInstanceConfig) => WidgetInstanceConfig,
        ) => editor.updateWidget(profile, widget.id, mutate);
        const patch = (value: Record<string, unknown>) =>
            change((current) => ({
                ...current,
                config: {...current.config, ...value},
            }));
        toggle(group, "Enabled", widget.enabled, (enabled) =>
            change((current) => ({...current, enabled})),
        );
        toggle(group, "Locked", widget.locked, (locked) =>
            change((current) => ({...current, locked})),
        );
        const config = widget.config;
        switch (widget.type) {
            case "clock": {
                const modes = ["digital", "digital-date", "world"];
                choice(
                    group,
                    "Clock display",
                    ["Time", "Time and date", "World clocks"],
                    modes.indexOf(text(config.mode)),
                    (selected) => patch({mode: modes[selected]}),
                );
                const formats = ["system", "12h", "24h"];
                choice(
                    group,
                    "Time format",
                    ["System", "12-hour", "24-hour"],
                    formats.indexOf(text(config.timeFormat)),
                    (value) => patch({timeFormat: formats[value]}),
                );
                toggle(
                    group,
                    "Show seconds",
                    config.showSeconds === true,
                    (showSeconds) => patch({showSeconds}),
                );
                toggle(
                    group,
                    "Show date",
                    config.showDate === true,
                    (showDate) => patch({showDate}),
                );
                toggle(
                    group,
                    "Show weekday",
                    config.showWeekday === true,
                    (showWeekday) => patch({showWeekday}),
                );
                entry(
                    group,
                    "Time zone (for example, Asia/Kolkata)",
                    text(config.timeZone),
                    (timeZone) => patch({timeZone: timeZone.trim() || null}),
                );
                const clocks = Array.isArray(config.worldClocks)
                    ? config.worldClocks.flatMap((item) => {
                          if (
                              item &&
                              typeof item === "object" &&
                              typeof item.label === "string" &&
                              typeof item.timeZone === "string"
                          ) {
                              return [`${item.label}, ${item.timeZone}`];
                          }
                          return [];
                      })
                    : [];
                multiline(
                    group,
                    "World clocks (label, time zone)",
                    clocks.join("\n"),
                    (value) => {
                        const worldClocks = value
                            .split(/\r?\n/)
                            .flatMap((line) => {
                                const [label, timeZone] = line
                                    .split(",")
                                    .map((part) => part.trim());
                                return label && timeZone
                                    ? [{label, timeZone}]
                                    : [];
                            })
                            .slice(0, 4);
                        patch({worldClocks});
                    },
                );
                break;
            }
            case "system": {
                const normalized = normalizeSystemConfig(config);
                const views: SystemView[] = [
                    "number",
                    "ring",
                    "bar",
                    "sparkline",
                ];
                const labels: Record<SystemMetric, string> = {
                    cpu: "CPU",
                    memory: "Memory",
                    network: "Network",
                };
                for (const metric of Object.keys(labels) as SystemMetric[]) {
                    const setMetric = (value: Record<string, unknown>) =>
                        change((current) => {
                            const metrics = normalizeSystemConfig(
                                current.config,
                            ).metrics;
                            return {
                                ...current,
                                config: {
                                    ...current.config,
                                    metrics: {
                                        ...metrics,
                                        [metric]: {
                                            ...metrics[metric],
                                            ...value,
                                        },
                                    },
                                },
                            };
                        });
                    toggle(
                        group,
                        `Show ${labels[metric]}`,
                        normalized.metrics[metric].enabled,
                        (enabled) => setMetric({enabled}),
                    );
                    choice(
                        group,
                        `${labels[metric]} display`,
                        ["Number", "Ring", "Bar", "Sparkline"],
                        views.indexOf(normalized.metrics[metric].view),
                        (selected) => setMetric({view: views[selected]}),
                    );
                }
                break;
            }
            case "calendar": {
                const calendar = normalizeCalendarConfig(config);
                choice(
                    group,
                    "First day of week",
                    ["Sunday", "Monday"],
                    calendar.weekStartsOn,
                    (weekStartsOn) => patch({weekStartsOn}),
                );
                toggle(
                    group,
                    "Show week numbers",
                    calendar.showWeekNumbers,
                    (showWeekNumbers) => patch({showWeekNumbers}),
                );
                break;
            }
            case "todo":
                pathRow(
                    window,
                    group,
                    "Todo.txt file",
                    text(config.path),
                    (path) => patch({path: path.trim()}),
                );
                toggle(
                    group,
                    "Show completed tasks",
                    config.includeCompleted === true,
                    (includeCompleted) => patch({includeCompleted}),
                );
                number(
                    group,
                    "Maximum visible tasks",
                    numeric(config.limit, 8),
                    1,
                    24,
                    1,
                    0,
                    (limit) => patch({limit}),
                );
                break;
            case "text":
                pathRow(
                    window,
                    group,
                    "Text file",
                    text(config.path),
                    (value) => {
                        const path = value.trim();
                        patch({path, source: path ? "file" : "inline"});
                    },
                );
                multiline(group, "Inline text", text(config.text), (value) =>
                    patch({text: value}),
                );
                number(
                    group,
                    "Maximum lines",
                    numeric(config.maxLines, 10),
                    1,
                    100,
                    1,
                    0,
                    (maxLines) => patch({maxLines}),
                );
                break;
            case "timer":
                number(
                    group,
                    "Duration in seconds",
                    numeric(config.durationSeconds, 300),
                    1,
                    86_400,
                    1,
                    0,
                    (durationSeconds) => patch({durationSeconds, timer: null}),
                );
                break;
            case "photos": {
                const initial = Array.isArray(config.roots)
                    ? config.roots
                          .filter((value) => typeof value === "string")
                          .join("\n")
                    : "";
                const row = multiline(
                    group,
                    "Photo folders (one per line, blank uses defaults)",
                    initial,
                    (value) => {
                        const roots = value
                            .split(/\r?\n/)
                            .map((part) => part.trim())
                            .filter(Boolean);
                        change((current) => {
                            const next = {...current.config};
                            if (roots.length) {
                                next.roots = roots;
                            } else {
                                delete next.roots;
                            }
                            return {...current, config: next};
                        });
                    },
                );
                action(group, "Add a photo folder", "Browse…", () =>
                    chooseFile(window, "Choose a folder", "folder", (file) => {
                        const path = file.get_path();
                        if (!path) return;
                        const [start, end] = row.buffer.get_bounds();
                        const current = row.buffer
                            .get_text(start, end, true)
                            .trim();
                        row.buffer.set_text(
                            [current, path].filter(Boolean).join("\n"),
                            -1,
                        );
                    }),
                );
                number(
                    group,
                    "Maximum photo names",
                    numeric(config.limit, 6),
                    1,
                    24,
                    1,
                    0,
                    (limit) => patch({limit}),
                );
                break;
            }
        }
        action(group, "Remove this widget from the profile", "Remove", () => {
            editor.change((config) => {
                const current = config.profiles[profile];
                return current
                    ? {
                          ...config,
                          profiles: {
                              ...config.profiles,
                              [profile]: {
                                  ...current,
                                  widgets: current.widgets.filter(
                                      (item) => item.id !== widget.id,
                                  ),
                              },
                          },
                      }
                    : config;
            });
            editor.flush();
        });
        return group;
    });
}

function multiline(
    group: Group,
    name: string,
    text: string,
    change: (value: string) => void,
) {
    const row = new Adw.ActionRow({title: name});
    const view = new Gtk.TextView({
        wrap_mode: Gtk.WrapMode.WORD_CHAR,
        left_margin: 6,
        right_margin: 6,
        top_margin: 6,
        bottom_margin: 6,
        accessible_role: Gtk.AccessibleRole.TEXT_BOX,
    });
    view.buffer.set_text(text, -1);
    view.buffer.connect("changed", (buffer) => {
        const [start, end] = buffer.get_bounds();
        change(buffer.get_text(start, end, true));
    });
    addSuffix(
        row,
        new Gtk.ScrolledWindow({
            min_content_width: 220,
            min_content_height: 72,
            hexpand: true,
            child: view,
        }),
    );
    group.add(row);
    return view;
}

function pathRow(
    window: PreferencesWindow,
    group: Group,
    name: string,
    path: string,
    change: (value: string) => void,
): void {
    const row = entry(group, name, path, change);
    const browse = new Gtk.Button({label: "Browse…", valign: Gtk.Align.CENTER});
    browse.connect("clicked", () =>
        chooseFile(window, `Choose ${name.toLowerCase()}`, "open", (file) => {
            const selected = file.get_path();
            if (selected) {
                row.set_text(selected);
            }
        }),
    );
    addSuffix(row, browse);
}
