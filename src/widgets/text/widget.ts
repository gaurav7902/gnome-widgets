import Pango from "gi://Pango";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import {renderTextView} from "../../lib/text-view.js";
import {resolveWidgetFile} from "../../services/gio-file-content.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

export class TextWidget {
    private readonly frame;
    private readonly label = new St.Label({style_class: "lm-text-content"});
    private config: WidgetInstanceConfig;
    private contents: string | null = null;
    private error: string | null = null;

    constructor(context: WidgetContext) {
        this.config = context.config;
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: this.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-text-widget",
        });
        this.label.clutter_text.line_wrap = true;
        this.label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        this.label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this.label.y_expand = true;
        this.frame.body.add_child(this.label);
        this.render();
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        if (
            resolveWidgetFile("text", config.config) !==
            resolveWidgetFile("text", this.config.config)
        ) {
            this.contents = null;
            this.error = null;
        }
        this.config = config;
        this.frame.updateStyle(config.style);
        this.render();
    }

    updateContents(contents: string): void {
        this.contents = contents.slice(0, 20_000);
        this.error = null;
        this.render();
    }

    showError(message = _("Unable to read text source")): void {
        this.error = message;
        this.render();
    }

    destroy(): void {
        this.frame.destroy();
    }

    private render(): void {
        if (
            this.error !== null ||
            (resolveWidgetFile("text", this.config.config) &&
                this.contents === null)
        ) {
            this.label.set_text(this.error ?? _("Loading text…"));
            return;
        }
        const view = renderTextView(
            this.contents === null
                ? this.config.config
                : {...this.config.config, text: this.contents},
        );
        const text = view.text || _("No text");
        this.label.set_text(
            text.slice(0, 20_000) + (view.truncated ? "…" : ""),
        );
    }
}

export const create = (context: WidgetContext): TextWidget =>
    new TextWidget(context);
