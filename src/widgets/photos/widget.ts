import Pango from "gi://Pango";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import type {SizeClass} from "../../lib/layout.js";
import {selectPhotos, type PhotoEntry} from "../../lib/photos.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

const visibleRows: Record<SizeClass, number> = {
    compact: 3,
    regular: 8,
    large: 14,
};

export class PhotosWidget {
    private readonly frame;
    private readonly status = new St.Label({text: _("Looking for photos…")});
    private config: WidgetInstanceConfig;
    private entries: readonly PhotoEntry[] | null = null;
    private sizeClass: SizeClass = "regular";
    private error: string | null = null;

    constructor(context: WidgetContext) {
        this.config = context.config;
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: this.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-photos",
        });
        this.frame.body.add_child(this.status);
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        if (
            JSON.stringify(config.config.roots) !==
            JSON.stringify(this.config.config.roots)
        ) {
            this.entries = null;
            this.error = null;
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

    updateEntries(entries: readonly PhotoEntry[]): void {
        this.entries = entries;
        this.error = null;
        this.render();
    }

    showError(message = _("Unable to read photo folders")): void {
        this.entries = [];
        this.error = message;
        this.render();
    }

    destroy(): void {
        this.frame.destroy();
    }

    private render(): void {
        for (const child of this.frame.body.get_children()) {
            if (child !== this.status) {
                child.destroy();
            }
        }
        const rawLimit = this.config.config.limit;
        const limit =
            typeof rawLimit === "number" && Number.isFinite(rawLimit)
                ? rawLimit
                : 6;
        const entries = selectPhotos(
            this.entries ?? [],
            Math.min(limit, visibleRows[this.sizeClass]),
        );
        this.status.set_text(
            this.error ??
                (this.entries ? _("No photos") : _("Looking for photos…")),
        );
        this.status.visible = entries.length === 0;
        for (const photo of entries) {
            const row = new St.Label({
                text: photo.name,
                style_class: "lm-photos-row",
            });
            row.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this.frame.body.add_child(row);
        }
    }
}

export const create = (context: WidgetContext): PhotosWidget =>
    new PhotosWidget(context);
