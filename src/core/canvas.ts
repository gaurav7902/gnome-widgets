import St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import {Signals} from "./lifecycle.js";
import {RateLimitedLogger} from "./log.js";
import type {WidgetActor} from "./registry.js";
import {clampRect, type Rect, type WorkArea} from "../lib/layout.js";

export type {WorkArea};

export class Canvas {
    private actor: InstanceType<typeof St.Widget> | null = null;
    private readonly signals = new Signals();
    private readonly logger = new RateLimitedLogger();
    private readonly relayoutListeners = new Set<() => void>();

    enable(): void {
        if (this.actor) {
            return;
        }
        const layout = Main.layoutManager;
        const background = layout._backgroundGroup;
        if (typeof background?.add_child !== "function") {
            throw new Error(
                "GNOME Shell desktop background group is unavailable",
            );
        }
        const actor = new St.Widget({
            reactive: false,
            can_focus: false,
            style_class: "lm-canvas",
        });
        this.actor = actor;
        background.add_child(actor);

        const signal = layout.connect("monitors-changed", () => {
            for (const listener of this.relayoutListeners) {
                this.logger.guard("canvas-relayout", listener);
            }
        });
        this.signals.add({
            disconnect: () =>
                this.logger.guard("canvas-disconnect", () =>
                    layout.disconnect(signal),
                ),
        });
    }

    addChild(child: WidgetActor): void {
        this.actor?.add_child?.(child);
    }

    setLayout(child: WidgetActor, rect: Rect): void {
        const {x, y, w, h} = clampRect(rect, this.workArea);
        child.set_position(x, y);
        child.set_size?.(w, h);
    }

    subscribeRelayout(listener: () => void): () => void {
        this.relayoutListeners.add(listener);
        return () => this.relayoutListeners.delete(listener);
    }

    get workArea(): WorkArea {
        const layout = Main.layoutManager as typeof Main.layoutManager & {
            primaryIndex?: number;
            getWorkAreaForMonitor?: (index: number) => {
                x: number;
                y: number;
                width: number;
                height: number;
            };
        };
        const monitor = layout.primaryMonitor;
        if (!monitor) {
            return {x: 0, y: 0, w: 0, h: 0};
        }
        const area =
            layout.primaryIndex === undefined
                ? monitor
                : (layout.getWorkAreaForMonitor?.(layout.primaryIndex) ??
                  monitor);
        return {x: area.x, y: area.y, w: area.width, h: area.height};
    }

    disable(): void {
        this.signals.disconnectAll();
        this.relayoutListeners.clear();
        const actor = this.actor;
        this.actor = null;
        actor?.destroy();
    }
}
