import Pango from "gi://Pango";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import type {SizeClass} from "../../lib/layout.js";
import type {BatteryInfo} from "../../lib/battery.js";
import {renderBatteryView} from "../../lib/battery-view.js";
import type {BatterySnapshot} from "../../services/upower.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

export class BatteryWidget {
    private readonly frame;
    private readonly title = new St.Label({style_class: "lm-battery-title"});
    private readonly detail = new St.Label({style_class: "lm-battery-detail"});
    private value: BatteryInfo | null = null;
    private sizeClass: SizeClass = "regular";

    constructor(context: WidgetContext) {
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: context.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-battery",
        });
        for (const label of [this.title, this.detail]) {
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this.frame.body.add_child(label);
        }
        this.render();
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        this.frame.updateStyle(config.style);
    }

    setSizeClass(sizeClass: SizeClass): void {
        if (sizeClass !== this.sizeClass) {
            this.sizeClass = sizeClass;
            this.render();
        }
    }

    updateBattery(snapshot: BatterySnapshot): void {
        this.value = snapshot.primary;
        this.render();
    }

    destroy(): void {
        this.frame.destroy();
    }

    private render(): void {
        const view = renderBatteryView(this.value);
        this.title.set_style(
            this.sizeClass === "compact" ? "font-size: 18px;" : "",
        );
        this.title.set_text(view.available ? view.title : _("No battery"));
        this.detail.set_text(
            view.available
                ? view.detail
                : _("Battery information is unavailable"),
        );
        this.detail.visible = this.sizeClass !== "compact";
    }
}

export const create = (context: WidgetContext): BatteryWidget =>
    new BatteryWidget(context);
