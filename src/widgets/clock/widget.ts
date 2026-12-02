import Pango from "gi://Pango";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import {renderClockView, type ClockSizeClass} from "../../lib/clock.js";
import type {TickSubscription} from "../../lib/ticker.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

const textSize: Record<ClockSizeClass, number> = {
    compact: 23,
    regular: 37,
    large: 52,
};

export class ClockWidget {
    private readonly frame;
    private readonly primary = new St.Label({style_class: "lm-clock-primary"});
    private readonly secondary = new St.Label({
        style_class: "lm-clock-secondary",
    });
    private readonly tertiary = new St.Label({
        style_class: "lm-clock-tertiary",
    });
    private subscription: TickSubscription | null = null;
    private interval = 0;
    private config: WidgetInstanceConfig;
    private sizeClass: ClockSizeClass = "regular";

    constructor(private readonly context: WidgetContext) {
        this.config = context.config;
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: this.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-clock",
        });
        for (const label of [this.primary, this.secondary, this.tertiary]) {
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this.frame.body.add_child(label);
        }
        this.update(this.config);
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        this.config = config;
        this.frame.updateStyle(config.style);
        const interval = config.config.showSeconds === true ? 1000 : 60_000;
        if (interval !== this.interval) {
            this.subscription?.release();
            this.interval = interval;
            this.subscription = this.context.ticker.acquire(
                interval,
                (timestamp) => this.render(timestamp),
            );
        }
        this.render(Date.now());
    }

    setSizeClass(sizeClass: ClockSizeClass): void {
        if (sizeClass !== this.sizeClass) {
            this.sizeClass = sizeClass;
            this.render(Date.now());
        }
    }

    destroy(): void {
        this.subscription?.release();
        this.subscription = null;
        this.frame.destroy();
    }

    private render(timestamp: number): void {
        const view = renderClockView(
            new Date(timestamp),
            this.sizeClass,
            this.config.config,
        );
        const size =
            view.mode === "world"
                ? Math.min(24, textSize[this.sizeClass])
                : view.showSeconds && this.sizeClass === "compact"
                  ? 18
                  : textSize[this.sizeClass];
        this.primary.set_style(
            `font-size: ${Math.round(size * this.config.style.textScale)}px;`,
        );
        this.primary.set_text(view.primary);
        this.secondary.visible =
            this.sizeClass !== "compact" && view.secondary !== null;
        this.secondary.set_text(view.secondary ?? "");
        this.tertiary.visible =
            this.sizeClass === "large" && view.tertiary !== null;
        this.tertiary.set_text(view.tertiary ?? "");
    }
}

export const create = (context: WidgetContext): ClockWidget =>
    new ClockWidget(context);
