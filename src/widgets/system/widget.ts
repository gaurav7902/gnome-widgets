import Clutter from "gi://Clutter";
import Pango from "gi://Pango";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext} from "../../core/registry.js";
import type {WidgetInstanceConfig} from "../../lib/config.js";
import type {SizeClass} from "../../lib/layout.js";
import {
    mergeSystemSnapshot,
    normalizeSystemConfig,
    renderSystemMetrics,
    type SystemMetric,
    type SystemMetricView,
    type SystemSnapshot,
} from "../../lib/system.js";
import {Bar} from "../../ui/bar.js";
import {RingGauge} from "../../ui/ringgauge.js";
import {Sparkline} from "../../ui/sparkline.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

interface MetricRow {
    value: InstanceType<typeof St.Label>;
    graph?: Bar | RingGauge | Sparkline;
}

export class SystemWidget {
    private readonly frame;
    private readonly metrics = new St.BoxLayout({
        style_class: "lm-system-metrics",
    });
    private readonly rows = new Map<SystemMetric, MetricRow>();
    private readonly history = new Map<SystemMetric, number[]>();
    private readonly unsubscribe: () => void;
    private config: WidgetInstanceConfig;
    private sizeClass: SizeClass = "regular";
    private signature = "";
    private snapshot: SystemSnapshot = {
        cpu: null,
        memory: null,
        network: [],
        timestamp: 0,
    };
    private readonly received = new Set<SystemMetric>();

    constructor(context: WidgetContext) {
        this.config = context.config;
        this.frame = createWidgetFrame({
            theme: context.theme,
            style: this.config.style,
            title: _(manifest.label),
            icon: manifest.icon,
            className: "lm-system",
        });
        this.frame.body.add_child(this.metrics);
        this.unsubscribe = context.theme.subscribe(() => this.applyPalette());
        this.render();
    }

    get actor() {
        return this.frame.root;
    }

    update(config: WidgetInstanceConfig): void {
        this.config = config;
        this.frame.updateStyle(config.style);
        this.render();
        this.applyPalette();
    }

    setSizeClass(sizeClass: SizeClass): void {
        if (this.sizeClass !== sizeClass) {
            this.sizeClass = sizeClass;
            this.render();
        }
    }

    updateSnapshot(snapshot: SystemSnapshot, key: SystemMetric): void {
        this.snapshot = mergeSystemSnapshot(this.snapshot, snapshot, key);
        this.received.add(key);
        const metric = renderSystemMetrics(
            this.snapshot,
            this.config.config,
        ).find((item) => item.metric === key);
        if (metric?.value != null) {
            const points = this.history.get(key) ?? [];
            points.push(metric.value);
            if (points.length > 60) {
                points.shift();
            }
            this.history.set(key, points);
        }
        this.render();
    }

    destroy(): void {
        this.unsubscribe();
        this.frame.destroy();
        this.rows.clear();
        this.history.clear();
    }

    private render(): void {
        const config = normalizeSystemConfig(this.config.config);
        const metrics = renderSystemMetrics(this.snapshot, config);
        const signature = JSON.stringify([config, this.sizeClass]);
        if (signature !== this.signature) {
            this.signature = signature;
            this.metrics.destroy_all_children();
            this.rows.clear();
            const vertical =
                config.layout === "vertical" || this.sizeClass === "compact";
            this.metrics.set_style(vertical ? "spacing: 3px;" : "");
            this.metrics.orientation = vertical
                ? Clutter.Orientation.VERTICAL
                : Clutter.Orientation.HORIZONTAL;
            for (const metric of metrics) {
                this.rows.set(
                    metric.metric,
                    this.createRow(metric, config.showLabels, vertical),
                );
            }
            if (!metrics.length) {
                this.metrics.add_child(
                    new St.Label({text: _("No metrics enabled")}),
                );
            }
        }
        for (const metric of metrics) {
            const row = this.rows.get(metric.metric);
            if (!row) {
                continue;
            }
            row.value.set_text(
                this.received.has(metric.metric) ? metric.text : _("Waiting…"),
            );
            if (row.graph instanceof Sparkline) {
                row.graph.setValues(this.history.get(metric.metric) ?? []);
            } else if (row.graph) {
                row.graph.setValue(this.graphFraction(metric));
            }
        }
    }

    private createRow(
        metric: SystemMetricView,
        showLabel: boolean,
        vertical: boolean,
    ): MetricRow {
        const container = new St.BoxLayout({
            orientation: vertical
                ? Clutter.Orientation.HORIZONTAL
                : Clutter.Orientation.VERTICAL,
            style_class: "lm-system-row",
            x_expand: !vertical,
        });
        const value = new St.Label({style_class: "lm-system-value"});
        value.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        if (showLabel) {
            const label = new St.Label({
                text: metric.label,
                style_class: "lm-system-label",
            });
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            container.add_child(label);
        }
        container.add_child(value);
        this.metrics.add_child(container);
        if (this.sizeClass === "compact" || metric.view === "number") {
            return {value};
        }
        const theme = this.frame.theme;
        const graph =
            metric.view === "ring"
                ? new RingGauge({
                      theme,
                      diameter: vertical ? 20 : 38,
                      thickness: 3,
                  })
                : metric.view === "bar"
                  ? new Bar({theme, width: vertical ? 44 : 60, height: 6})
                  : new Sparkline(theme, 60, 64, vertical ? 18 : 25);
        container.add_child(
            graph.actor as unknown as InstanceType<typeof St.Widget>,
        );
        return {value, graph};
    }

    private graphFraction(metric: SystemMetricView): number {
        const value = metric.value ?? 0;
        if (metric.metric === "network") {
            const peak = Math.max(1, ...(this.history.get("network") ?? []));
            return value / peak;
        }
        return value / 100;
    }

    private applyPalette(): void {
        const {accent, surfaceAlt} = this.frame.theme.palette;
        for (const {graph} of this.rows.values()) {
            if (graph instanceof Sparkline) {
                graph.setColors(accent);
            } else if (graph) {
                graph.setColor(accent);
                graph.setTrack(surfaceAlt);
            }
        }
    }
}

export const create = (context: WidgetContext): SystemWidget =>
    new SystemWidget(context);
