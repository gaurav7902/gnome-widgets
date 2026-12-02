import NativeAdw from "gi://Adw";
import NativeGtk from "gi://Gtk";
import type Gio from "gi://Gio";
import type AdwTypes from "@girs/adw-1/adw-1";
import type GtkTypes from "@girs/gtk-4.0/gtk-4.0";

export const Adw = NativeAdw as unknown as typeof AdwTypes;
export const Gtk = NativeGtk as unknown as typeof GtkTypes;
export type PreferencesWindow = AdwTypes.PreferencesWindow;
export type Page = AdwTypes.PreferencesPage;
export type Group = AdwTypes.PreferencesGroup;

export function choice(
    group: Group,
    title: string,
    labels: readonly string[],
    selected: number,
    change: (selected: number) => void,
) {
    const row = new Adw.ComboRow({
        title,
        model: Gtk.StringList.new([...labels]),
        selected: Math.max(0, selected),
    });
    row.connect("notify::selected", () => {
        if (row.selected < labels.length) {
            change(row.selected);
        }
    });
    group.add(row);
    return row;
}

export function toggle(
    group: Group,
    title: string,
    active: boolean,
    change: (active: boolean) => void,
): void {
    const row = new Adw.SwitchRow({title, active});
    row.connect("notify::active", () => change(row.active));
    group.add(row);
}

export function number(
    group: Group,
    title: string,
    value: number,
    min: number,
    max: number,
    step: number,
    digits: number,
    change: (value: number) => void,
): void {
    const row = new Adw.SpinRow({
        title,
        digits,
        adjustment: new Gtk.Adjustment({
            value,
            lower: min,
            upper: max,
            step_increment: step,
            page_increment: step * 5,
        }),
    });
    row.connect("notify::value", () => change(row.value));
    group.add(row);
}

export function action(
    group: Group,
    title: string,
    label: string,
    callback: () => void,
) {
    const button = new Gtk.Button({label, valign: Gtk.Align.CENTER});
    button.connect("clicked", callback);
    const row = new Adw.ActionRow({title});
    addSuffix(row, button);
    group.add(row);
    return row;
}

export function entry(
    group: Group,
    title: string,
    text: string,
    change: (text: string) => void,
) {
    const row = new Adw.EntryRow({title, text});
    row.connect("changed", () => change(row.get_text()));
    group.add(row);
    return row;
}

// The pinned GIR packages describe the same native Gtk widgets through
// different transitive type versions. Both operate on GTK 4 in this process.
export function addSuffix(
    row: AdwTypes.ActionRow | AdwTypes.EntryRow,
    widget: GtkTypes.Widget,
): void {
    row.add_suffix(
        widget as unknown as Parameters<AdwTypes.ActionRow["add_suffix"]>[0],
    );
}

export function chooseFile(
    window: PreferencesWindow,
    title: string,
    mode: "open" | "folder" | "save",
    receive: (file: Gio.File) => void,
): void {
    const dialog = new Gtk.FileChooserNative({
        title,
        transient_for: window as unknown as GtkTypes.Window,
        action:
            mode === "save"
                ? Gtk.FileChooserAction.SAVE
                : mode === "folder"
                  ? Gtk.FileChooserAction.SELECT_FOLDER
                  : Gtk.FileChooserAction.OPEN,
        accept_label: mode === "save" ? "Save" : "Select",
        modal: true,
    });
    if (mode === "save") {
        dialog.set_current_name("lumen-profiles.json");
    }
    dialog.connect("response", (_dialog, response) => {
        const file =
            response === Gtk.ResponseType.ACCEPT ? dialog.get_file() : null;
        dialog.destroy();
        if (file) {
            receive(file as unknown as Gio.File);
        }
    });
    dialog.show();
}
