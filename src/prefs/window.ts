import Gio from "gi://Gio";
import GLib from "gi://GLib";
import {widgetGroups} from "./widgets.js";
import {PreferencesEditor} from "./editor.js";
import {PreferencesModel} from "./model.js";
import {
    action,
    Adw,
    choice,
    chooseFile,
    entry,
    number,
    toggle,
    type Group,
    type PreferencesWindow,
} from "./toolkit.js";

export function buildPreferences(
    window: PreferencesWindow,
    settings: Gio.Settings,
): void {
    const editor = new PreferencesEditor(settings);
    const general = new Adw.PreferencesPage({
        title: "General",
        icon_name: "preferences-system-symbolic",
    });
    const appearance = new Adw.PreferencesPage({
        title: "Appearance",
        icon_name: "applications-graphics-symbolic",
    });
    const widgets = new Adw.PreferencesPage({
        title: "Widgets",
        icon_name: "view-grid-symbolic",
    });
    window.add(general);
    window.add(appearance);
    window.add(widgets);

    const desktop = new Adw.PreferencesGroup({title: "Desktop"});
    general.add(desktop);
    desktop.add(
        new Adw.ActionRow({
            title: "Arrange widgets",
            subtitle:
                "Use Arrange widgets in the Lumen panel menu to move and resize widgets.",
        }),
    );
    toggle(
        desktop,
        "Lock layout",
        settings.get_boolean("lock-layout"),
        (enabled) => settings.set_boolean("lock-layout", enabled),
    );
    toggle(
        desktop,
        "Panel indicator",
        settings.get_boolean("show-panel-indicator"),
        (enabled) => settings.set_boolean("show-panel-indicator", enabled),
    );

    toggle(
        desktop,
        "Debug logging",
        settings.get_boolean("debug-logging"),
        (enabled) => settings.set_boolean("debug-logging", enabled),
    );

    let profileGroup: Group | null = null;
    let widgetRows: Group[] = [];
    let snapshot = "";
    const refresh = (force = false) => {
        const config = editor.config;
        const {activeProfile, profiles} = config;
        const profileIds = Object.keys(profiles);
        const currentWidgets = profiles[activeProfile].widgets;
        const next = JSON.stringify([
            activeProfile,
            profileIds.map((id) => profiles[id].name),
            currentWidgets.map(({id, type}) => [id, type]),
        ]);
        if (!force && snapshot === next) {
            return;
        }
        snapshot = next;
        if (profileGroup) {
            general.remove(profileGroup);
        }
        profileGroup = new Adw.PreferencesGroup({title: "Profiles"});
        general.add(profileGroup);
        choice(
            profileGroup,
            "Active profile",
            profileIds.map((id) => profiles[id].name),
            profileIds.indexOf(activeProfile),
            (index) => {
                editor.change((latest) => {
                    const model = new PreferencesModel(latest);
                    model.selectProfile(profileIds[index]);
                    return model.value;
                });
                editor.flush();
            },
        );
        const profileName = entry(
            profileGroup,
            "New profile name",
            "",
            () => {},
        );
        action(profileGroup, "Duplicate the current profile", "Create", () => {
            const name = profileName.get_text().trim();
            if (!name) {
                window.add_toast(
                    new Adw.Toast({title: "Enter a name for the new profile"}),
                );
                return;
            }
            editor.change((latest) => {
                const model = new PreferencesModel(latest);
                const base =
                    name
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, "") || "profile";
                let id = base;
                let suffix = 2;
                while (Object.hasOwn(latest.profiles, id)) {
                    id = `${base}-${suffix++}`;
                }
                model.createProfile(id, name);
                return model.value;
            });
            editor.flush();
        });
        const inactive = profileIds.filter((id) => id !== activeProfile);
        if (inactive.length) {
            let selected = inactive[0];
            choice(
                profileGroup,
                "Inactive profile to remove",
                inactive.map((id) => profiles[id].name),
                0,
                (index) => {
                    selected = inactive[index];
                },
            );
            action(
                profileGroup,
                "Remove the selected inactive profile",
                "Remove profile",
                () => {
                    const dialog = new Adw.AlertDialog({
                        heading: "Remove this profile?",
                        body: "Its widget settings and layout will be removed.",
                    });
                    dialog.add_response("cancel", "Cancel");
                    dialog.add_response("remove", "Remove");
                    dialog.set_response_appearance(
                        "remove",
                        Adw.ResponseAppearance.DESTRUCTIVE,
                    );
                    dialog.set_default_response("cancel");
                    dialog.set_close_response("cancel");
                    dialog.connect("response", (_dialog, response) => {
                        if (response === "remove") {
                            editor.change((latest) => {
                                const model = new PreferencesModel(latest);
                                model.removeProfile(selected);
                                return model.value;
                            });
                            editor.flush();
                        }
                    });
                    dialog.present(window);
                },
            );
        }
        for (const row of widgetRows) {
            widgets.remove(row);
        }
        widgetRows = widgetGroups(
            widgets,
            window,
            editor,
            activeProfile,
            currentWidgets,
        );
    };
    refresh();

    const backup = new Adw.PreferencesGroup({title: "Backup and restore"});
    general.add(backup);
    const status = new Adw.ActionRow({
        title: "Profile files",
        subtitle: "Import and export all profiles as JSON.",
    });
    const setStatus = (text: string) => status.set_subtitle(text);
    backup.add(status);
    action(backup, "Export profiles", "Export…", () =>
        chooseFile(window, "Export Lumen profiles", "save", (file) => {
            const json = editor.export();
            file.replace_contents_bytes_async(
                new GLib.Bytes(new TextEncoder().encode(json)),
                null,
                false,
                Gio.FileCreateFlags.NONE,
                null,
                (_source, result) => {
                    try {
                        file.replace_contents_finish(result);
                        setStatus("Profiles exported.");
                    } catch {
                        setStatus("Could not write the profile file.");
                    }
                },
            );
        }),
    );
    action(backup, "Replace profiles from a JSON file", "Import…", () =>
        chooseFile(window, "Import Lumen profiles", "open", (file) => {
            file.load_contents_async(null, (_source, result) => {
                try {
                    const [, bytes] = file.load_contents_finish(result);
                    if (
                        bytes.length > 5_000_000 ||
                        !editor.import(new TextDecoder().decode(bytes))
                    ) {
                        setStatus(
                            "Invalid Lumen profile file. Your profiles were kept.",
                        );
                        return;
                    }
                    refresh(true);
                    setStatus("Profiles imported.");
                } catch {
                    setStatus("Could not read the profile file.");
                }
            });
        }),
    );

    addAppearance(appearance, settings);
    const handle = settings.connect("changed::profiles-json", () => refresh());
    window.connect("close-request", () => {
        editor.flush();
        settings.disconnect(handle);
        return false;
    });
}

function addAppearance(
    page: InstanceType<typeof Adw.PreferencesPage>,
    settings: Gio.Settings,
): void {
    const surface = new Adw.PreferencesGroup({title: "Widget surfaces"});
    page.add(surface);
    const presets = ["system", "light", "dark", "nord", "dracula", "gruvbox"];
    choice(
        surface,
        "Theme",
        ["System", "Light", "Dark", "Nord", "Dracula", "Gruvbox"],
        presets.indexOf(settings.get_string("theme-preset")),
        (selected) => settings.set_string("theme-preset", presets[selected]),
    );
    choice(
        surface,
        "Surface",
        ["Solid", "Translucent"],
        settings.get_int("glass-tier") === 0 ? 0 : 1,
        (selected) => settings.set_int("glass-tier", selected),
    );
    number(
        surface,
        "Corner radius",
        settings.get_int("corner-radius"),
        0,
        64,
        1,
        0,
        (radius) => settings.set_int("corner-radius", radius),
    );
    number(
        surface,
        "Opacity",
        settings.get_double("global-opacity"),
        0.1,
        1,
        0.05,
        2,
        (opacity) => settings.set_double("global-opacity", opacity),
    );
    const accents = new Adw.PreferencesGroup({title: "Accent color"});
    page.add(accents);
    toggle(
        accents,
        "Follow GNOME accent",
        settings.get_boolean("follow-system-accent"),
        (enabled) => settings.set_boolean("follow-system-accent", enabled),
    );
    const colors = [
        "",
        "blue",
        "teal",
        "green",
        "yellow",
        "orange",
        "red",
        "pink",
        "purple",
        "slate",
        "brown",
    ];
    choice(
        accents,
        "Accent override",
        [
            "Automatic",
            "Blue",
            "Teal",
            "Green",
            "Yellow",
            "Orange",
            "Red",
            "Pink",
            "Purple",
            "Slate",
            "Brown",
        ],
        colors.indexOf(settings.get_string("accent-override")),
        (selected) => settings.set_string("accent-override", colors[selected]),
    );
}
