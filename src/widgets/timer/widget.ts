import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import type {SizeClass} from "../../lib/layout.js";
import type {TickSubscription} from "../../lib/ticker.js";
import {renderTimerView} from "../../lib/timer-view.js";
import {
    normalizeTimerState,
    pauseTimer,
    remainingSeconds,
    resetTimer,
    startTimer,
    type TimerState,
} from "../../lib/timer.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

export class TimerWidget {
    private readonly frame;
    private readonly title = new St.Label({style_class: "lm-timer-title"});
    private readonly detail = new St.Label({style_class: "lm-timer-detail"});
    private readonly startButton;
    private readonly pauseButton;
    private state: TimerState;
    private subscription: TickSubscription | null = null;
    private sizeClass: SizeClass = "regular";

    constructor(private readonly context: WidgetContext) {
        const {config, theme} = context;
        this.state = normalizeTimerState(
            config.config.timer,
            config.config.durationSeconds,
        );
        this.frame = createWidgetFrame({
            theme,
            style: config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-timer",
        });
        this.frame.body.add_child(this.title);
        this.frame.body.add_child(this.detail);
        const actions = new St.BoxLayout({style_class: "lm-timer-actions"});
        this.startButton = this.button(_("Start"), () =>
            this.commit({
                ...startTimer(
                    this.state.durationSeconds ||
                        this.state.initialDuration ||
                        300,
                ),
                initialDuration: this.state.initialDuration,
            }),
        );
        this.pauseButton = this.button(_("Pause"), () =>
            this.commit(pauseTimer(this.state)),
        );
        actions.add_child(this.startButton);
        actions.add_child(this.pauseButton);
        actions.add_child(
            this.button(_("Reset"), () => this.commit(resetTimer(this.state))),
        );
        this.frame.body.add_child(actions);
        this.render(Date.now());
        this.syncTicker();
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        this.frame.updateStyle(config.style);
        this.state = normalizeTimerState(
            config.config.timer,
            config.config.durationSeconds,
        );
        this.render(Date.now());
        this.syncTicker();
    }

    setSizeClass(sizeClass: SizeClass): void {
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

    private button(label: string, action: () => void) {
        const button = new St.Button({
            label,
            style_class: "button lm-timer-button",
            reactive: true,
            can_focus: true,
        });
        button.connect("clicked", action);
        return button;
    }

    private commit(state: TimerState): void {
        this.state = state;
        this.context.saveConfig({timer: {...state}});
        this.render(Date.now());
        this.syncTicker();
    }

    private syncTicker(): void {
        if (this.state.running && !this.subscription) {
            this.subscription = this.context.ticker.acquire(1000, (now) => {
                if (remainingSeconds(this.state, now) === 0) {
                    this.commit(pauseTimer(this.state, now));
                } else {
                    this.render(now);
                }
            });
        } else if (!this.state.running) {
            this.subscription?.release();
            this.subscription = null;
        }
    }

    private render(now: number): void {
        const view = renderTimerView(this.state, now);
        const compact = this.sizeClass === "compact";
        this.title.set_style(compact ? "font-size: 16px;" : "");
        this.title.set_text(view.title);
        this.detail.set_text(view.detail);
        this.detail.visible = !compact;
        this.startButton.visible = !this.state.running;
        this.pauseButton.visible = this.state.running;
    }
}

export const create = (context: WidgetContext): TimerWidget =>
    new TimerWidget(context);
