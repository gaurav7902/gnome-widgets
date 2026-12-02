import Clutter from "gi://Clutter";
import Gio from "gi://Gio";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import type {SizeClass} from "../../lib/layout.js";
import {appendTodoLine, parseTodo, toggleTodoLine} from "../../lib/todotxt.js";
import {
    GioFileContentReader,
    resolveWidgetFile,
} from "../../services/gio-file-content.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

const visibleRows: Record<SizeClass, number> = {
    compact: 2,
    regular: 6,
    large: 12,
};

export class TodoWidget {
    private readonly frame;
    private readonly reader = new GioFileContentReader();
    private readonly list = new St.BoxLayout({
        orientation: Clutter.Orientation.VERTICAL,
        clip_to_allocation: true,
        y_expand: true,
    });
    private readonly status = new St.Label({style_class: "lm-todo-status"});
    private readonly entry = new St.Entry({
        hint_text: _("Add task"),
        style_class: "lm-todo-entry",
        can_focus: true,
        reactive: true,
        x_expand: true,
    });
    private config: WidgetInstanceConfig;
    private contents = "";
    private sizeClass: SizeClass = "regular";
    private pending: Gio.Cancellable | null = null;
    private destroyed = false;

    constructor(context: WidgetContext) {
        this.config = context.config;
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: this.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-todo",
        });
        const addRow = new St.BoxLayout({style_class: "lm-todo-add-row"});
        const add = new St.Button({
            label: _("Add"),
            style_class: "button lm-todo-button",
            can_focus: true,
            reactive: true,
        });
        const newTask = () => {
            const text = this.entry.get_text().trim();
            if (text) {
                void this.write(
                    (contents) => appendTodoLine(contents, text),
                    text,
                );
            }
        };
        add.connect("clicked", newTask);
        this.entry.clutter_text.connect("activate", newTask);
        addRow.add_child(this.entry);
        addRow.add_child(add);
        this.frame.body.add_child(addRow);
        this.frame.body.add_child(this.status);
        this.frame.body.add_child(this.list);
        this.render();
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        if (
            resolveWidgetFile("todo", config.config) !==
            resolveWidgetFile("todo", this.config.config)
        ) {
            this.pending?.cancel();
            this.pending = null;
            this.contents = "";
        }
        this.config = config;
        this.frame.updateStyle(config.style);
        this.render();
    }

    setSizeClass(sizeClass: SizeClass): void {
        if (sizeClass !== this.sizeClass) {
            this.sizeClass = sizeClass;
            this.render();
        }
    }

    updateContents(contents: string): void {
        if (
            contents !== this.contents ||
            this.status.get_text() !== _("No open tasks")
        ) {
            this.contents = contents;
            this.render();
        }
    }

    showError(message = _("Unable to read todo list")): void {
        this.status.set_text(message);
        this.status.visible = true;
    }

    destroy(): void {
        this.destroyed = true;
        this.pending?.cancel();
        this.pending = null;
        this.frame.destroy();
    }

    private render(): void {
        const config = this.config.config;
        const count =
            typeof config.limit === "number" && Number.isFinite(config.limit)
                ? Math.max(1, Math.round(config.limit))
                : 8;
        const limit = Math.min(count, visibleRows[this.sizeClass]);
        this.list.destroy_all_children();
        let shown = 0;
        for (const [index, line] of this.contents.split(/\r?\n/).entries()) {
            const item = parseTodo(line)[0];
            if (!item || (item.completed && config.includeCompleted !== true)) {
                continue;
            }
            const row = new St.Button({
                label: `${item.completed ? "✓" : "○"} ${item.priority ?? ""} ${item.text}`,
                accessible_name: item.completed
                    ? _("Mark task incomplete")
                    : _("Complete task"),
                style_class: "lm-todo-row",
                reactive: true,
                can_focus: true,
                x_align: Clutter.ActorAlign.START,
            });
            row.connect("clicked", () => {
                void this.write((contents) =>
                    toggleTodoLine(contents, index, line),
                );
            });
            this.list.add_child(row);
            shown++;
            if (shown >= limit) {
                break;
            }
        }
        this.status.set_text(_("No open tasks"));
        this.status.visible = shown === 0 && this.sizeClass !== "compact";
    }

    private async write(
        edit: (contents: string) => string,
        clear?: string,
    ): Promise<void> {
        if (this.destroyed || this.pending) {
            return;
        }
        const path = resolveWidgetFile("todo", this.config.config);
        if (!path) {
            return;
        }
        const cancellable = new Gio.Cancellable();
        this.pending = cancellable;
        try {
            const updated = await this.reader.updateAtomic(
                path,
                edit,
                cancellable,
            );
            if (!this.destroyed && !cancellable.is_cancelled()) {
                if (
                    clear !== undefined &&
                    this.entry.get_text().trim() === clear
                ) {
                    this.entry.set_text("");
                }
                this.updateContents(updated);
            }
        } catch {
            if (!this.destroyed && !cancellable.is_cancelled()) {
                this.showError(
                    _("Could not save tasks. The file may have changed."),
                );
            }
        } finally {
            if (this.pending === cancellable) {
                this.pending = null;
            }
        }
    }
}

export const create = (context: WidgetContext): TodoWidget =>
    new TodoWidget(context);
