import type {WidgetInstanceConfig} from "../lib/config.js";
import {RateLimitedLogger} from "./log.js";
import {Signals} from "./lifecycle.js";
import {ConfigStore, type SettingsAdapter} from "./store.js";
import {Canvas} from "./canvas.js";
import {WidgetRegistry, type WidgetInstance} from "./registry.js";
import {EditModeIntegration} from "./edit-integration.js";
import {widgetDefinitions} from "../widgets/index.js";
import {sizeClassForRect, type Rect, type WorkArea} from "../lib/layout.js";
import type {WidgetTheme} from "./theme-service.js";
import {
    resetWidgetRects,
    widgetPlacement,
    widgetRect,
} from "../lib/widget-layout.js";
import {EditModeSync} from "../lib/edit-mode-sync.js";
import {findFreeSlot} from "../lib/arrange.js";
import type {EditableWidget} from "./editmode.js";
import GLib from "gi://GLib";
import {SharedTicker, type TickScheduler} from "../lib/ticker.js";
import {WidgetSources} from "./widget-sources.js";

export interface RuntimeSettings extends SettingsAdapter {
    get_boolean(key: string): boolean;
    set_boolean(key: string, value: boolean): void;
    connect(signal: string, callback: () => void): number;
    disconnect(id: number): void;
}

export class WidgetRuntime {
    readonly store: ConfigStore;
    private readonly registry: WidgetRegistry;
    private readonly instances = new Map<string, WidgetInstance>();
    private readonly editMode: EditModeIntegration;
    private readonly signals = new Signals();
    private readonly logger = new RateLimitedLogger();
    private ticker: SharedTicker | null = null;
    private sources: WidgetSources | null = null;
    private readonly instanceTypes = new Map<string, string>();
    private destroyed = false;
    private readonly editModeSync = new EditModeSync();

    constructor(
        private readonly canvas: Canvas,
        private readonly settings: RuntimeSettings,
        private readonly theme: WidgetTheme,
    ) {
        this.store = new ConfigStore(settings);
        this.registry = new WidgetRegistry(widgetDefinitions, (error, type) =>
            console.warn(`Unable to create ${type}: ${String(error)}`),
        );
        this.editMode = new EditModeIntegration(
            () => this.canvas.workArea,
            {
                commit: (widgets) => this.commitEditModeChanges(widgets),
                preview: (widgets) => this.previewEditModeChanges(widgets),
                close: () => this.settings.set_boolean("edit-mode", false),
                defaultLayout: () => this.defaultLayoutSnapshot(),
            },
            this.theme,
        );
    }

    enable(): void {
        this.store.load();
        const scheduler: TickScheduler = {
            schedule: (delayMs, callback) =>
                GLib.timeout_add(GLib.PRIORITY_DEFAULT, delayMs, () => {
                    this.logger.guard("runtime-ticker", callback);
                    return GLib.SOURCE_REMOVE;
                }),
            cancel: (id) => GLib.Source.remove(id),
        };
        this.ticker = new SharedTicker(scheduler, (error) =>
            this.logger.warn("ticker-listener", String(error)),
        );
        this.sources = new WidgetSources(this.ticker);
        this.signals.add({
            disconnect: this.canvas.subscribeRelayout(() => {
                this.relayoutInstances();
                this.syncEditMode(true);
            }),
        });
        this.signals.add({
            disconnect: this.store.subscribeDiff((diff) => {
                void this.applyDiff(diff).catch((error) => {
                    this.logger.warn("runtime-update", String(error));
                });
            }),
        });
        this.connectSetting("changed::profiles-json", () => {
            if (!this.store.reloadIfChanged()) {
                return;
            }
            void this.reconcile()
                .then(() => this.syncEditMode(true))
                .catch((error) =>
                    this.logger.warn("runtime-reload", String(error)),
                );
        });
        this.connectSetting("changed::edit-mode", () => this.syncEditMode());
        this.connectSetting("changed::lock-layout", () => this.syncEditMode());
        void this.reconcile()
            .then(() => this.syncEditMode())
            .catch((error) => {
                console.warn(`Unable to create widgets: ${String(error)}`);
            });
        this.syncEditMode();
    }

    disable(): void {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.signals.disconnectAll();
        this.editMode.destroy();
        for (const id of this.instances.keys()) {
            this.logger.guard("runtime-destroy-widget", () =>
                this.destroyInstance(id),
            );
        }
        this.store.destroy();
        this.sources?.destroy();
        this.ticker?.destroy();
    }

    resetLayout(): void {
        if (this.destroyed) {
            return;
        }
        const layout = this.defaultLayoutSnapshot();
        this.commitEditModeChanges(layout);
        if (this.settings.get_boolean("edit-mode")) {
            this.syncEditMode(true);
        }
    }

    private defaultLayoutSnapshot(): EditableWidget[] {
        const widgets = this.activeWidgets();
        const area = this.canvas.workArea;
        const locked = this.settings.get_boolean("lock-layout");
        const lockedIds = new Set(
            widgets.filter((widget) => widget.locked).map(({id}) => id),
        );
        return resetWidgetRects(
            widgets,
            area,
            (type) => this.registry.getDefinition(type)?.manifest,
        ).map((item) => {
            const config = widgets.find(({id}) => id === item.id);
            const manifest = config
                ? this.registry.getDefinition(config.type)?.manifest
                : undefined;
            return {
                ...item,
                locked: locked || lockedIds.has(item.id),
                minSize: manifest?.minSize,
                resizable: manifest?.resizable,
            };
        });
    }

    addWidget(type: string): void {
        if (this.destroyed) {
            return;
        }
        const manifest = this.registry.getDefinition(type)?.manifest;
        if (!manifest) {
            return;
        }
        const size = manifest.defaultSize ?? {w: 320, h: 150};
        this.updateWidgets((widgets) => {
            const existingIds = new Set(widgets.map(({id}) => id));
            let number = widgets.length + 1;
            while (existingIds.has(`${type}-${number}`)) {
                number += 1;
            }
            const area = this.canvas.workArea;
            const occupied = widgets
                .filter((widget) => widget.enabled)
                .map((widget) => this.rectForConfig(widget, area));
            return [
                ...widgets,
                {
                    id: `${type}-${number}`,
                    type,
                    enabled: true,
                    locked: false,
                    anchor: "top-left",
                    pos: findFreeSlot(occupied, size, area),
                    size,
                    style: {
                        textScale: 1,
                        radius: 20,
                        opacity: null,
                        palette: null,
                    },
                    config: {},
                },
            ];
        });
    }

    private connectSetting(name: string, action: () => void): void {
        const id = this.settings.connect(name, () =>
            this.logger.guard(name, action),
        );
        this.signals.add({
            disconnect: () =>
                this.logger.guard("runtime-disconnect", () =>
                    this.settings.disconnect(id),
                ),
        });
    }

    private async applyDiff(diff: {
        added: string[];
        updated: string[];
        removed: string[];
    }): Promise<void> {
        for (const id of [...diff.removed, ...diff.added, ...diff.updated]) {
            await this.applyWidget(id);
        }
        this.syncEditMode();
    }

    private async reconcile(): Promise<void> {
        const ids = new Set([
            ...this.instances.keys(),
            ...this.activeWidgets().map(({id}) => id),
        ]);
        for (const id of ids) {
            await this.applyWidget(id);
        }
    }

    private async applyWidget(id: string): Promise<void> {
        if (this.destroyed) {
            return;
        }
        const config = this.activeWidgets().find((widget) => widget.id === id);
        if (!config?.enabled) {
            this.destroyInstance(id);
            return;
        }
        let instance = this.instances.get(id);
        if (instance && this.instanceTypes.get(id) !== config.type) {
            this.destroyInstance(id);
            instance = undefined;
        }
        if (!instance) {
            await this.createInstance(config);
            return;
        }
        instance.update(config);
        this.sources?.configure(instance, config);
        if (instance.actor) {
            this.layoutInstance(instance, config);
        }
    }

    private activeWidgets(): WidgetInstanceConfig[] {
        return (
            this.store.value.profiles[this.store.value.activeProfile]
                ?.widgets ?? []
        );
    }

    private async createInstance(config: WidgetInstanceConfig): Promise<void> {
        if (this.destroyed || !this.ticker || this.instances.has(config.id)) {
            return;
        }
        const id = config.id;
        let created: WidgetInstance | null = null;
        const instance = await this.registry.create(
            config.type,
            {
                id,
                config,
                theme: this.theme,
                ticker: this.ticker,
                saveConfig: (patch) => {
                    if (
                        !this.destroyed &&
                        created &&
                        this.instances.get(id) === created
                    ) {
                        this.updateWidgets((widgets) =>
                            widgets.map((widget) =>
                                widget.id === id
                                    ? {
                                          ...widget,
                                          config: {...widget.config, ...patch},
                                      }
                                    : widget,
                            ),
                        );
                    }
                },
            },
            () => !this.destroyed,
        );
        if (!instance) {
            return;
        }
        const current = this.activeWidgets().find(({id}) => id === config.id);
        if (
            this.destroyed ||
            !current?.enabled ||
            current.type !== config.type ||
            this.instances.has(config.id)
        ) {
            instance.destroy();
            return;
        }
        if (current !== config) {
            instance.update(current);
            config = current;
        }
        created = instance;
        this.instances.set(config.id, instance);
        this.instanceTypes.set(config.id, config.type);
        if (instance.actor) {
            this.canvas.addChild(instance.actor);
            this.layoutInstance(instance, config);
        }
        this.sources?.configure(instance, config);
    }

    private destroyInstance(id: string): void {
        const instance = this.instances.get(id);
        this.instances.delete(id);
        this.instanceTypes.delete(id);
        this.sources?.release(id);
        instance?.destroy();
    }

    private layoutInstance(
        instance: WidgetInstance,
        config: WidgetInstanceConfig,
    ): void {
        if (!instance.actor) {
            return;
        }
        const rect = this.rectForConfig(config, this.canvas.workArea);
        const standard = this.registry.getDefinition(config.type)?.manifest
            .defaultSize;
        if (standard) {
            instance.setSizeClass?.(sizeClassForRect(rect, standard));
        }
        this.canvas.setLayout(instance.actor, rect);
    }

    private relayoutInstances(): void {
        for (const [id, instance] of this.instances) {
            const config = this.activeWidgets().find(
                (widget) => widget.id === id,
            );
            if (config && instance.actor) {
                this.layoutInstance(instance, config);
            }
        }
    }

    private syncEditMode(force = false): void {
        if (this.destroyed) {
            return;
        }
        const enabled = this.settings.get_boolean("edit-mode");
        const locked = this.settings.get_boolean("lock-layout");
        const widgets = this.activeWidgets().filter((widget) => widget.enabled);
        const sync = () => {
            if (!enabled) {
                this.editMode.exit();
                return;
            }
            const area = this.canvas.workArea;
            this.editMode.enter(
                widgets.map((config) => {
                    const manifest = this.registry.getDefinition(
                        config.type,
                    )?.manifest;
                    return {
                        id: config.id,
                        rect: this.rectForConfig(config, area),
                        locked: locked || config.locked === true,
                        minSize: manifest?.minSize,
                        resizable: manifest?.resizable,
                    };
                }),
            );
        };
        if (force && enabled) {
            sync();
        } else {
            this.editModeSync.apply({enabled, locked, widgets}, sync);
        }
    }

    private previewEditModeChanges(widgets: readonly EditableWidget[]): void {
        if (this.destroyed) {
            return;
        }
        const configs = new Map(
            this.activeWidgets().map((config) => [config.id, config]),
        );
        for (const {id, rect} of widgets) {
            const instance = this.instances.get(id);
            const config = configs.get(id);
            if (instance?.actor && config) {
                const standard = this.registry.getDefinition(config.type)
                    ?.manifest.defaultSize;
                if (standard) {
                    instance.setSizeClass?.(sizeClassForRect(rect, standard));
                }
                this.canvas.setLayout(instance.actor, rect);
            }
        }
    }

    private rectForConfig(
        config: WidgetInstanceConfig,
        workArea: WorkArea,
    ): Rect {
        const minimum = this.registry.getDefinition(config.type)?.manifest
            .minSize;
        return widgetRect(config, workArea, minimum);
    }

    private commitEditModeChanges(widgets: readonly EditableWidget[]): void {
        if (this.destroyed) {
            return;
        }
        const area = this.canvas.workArea;
        const rects = new Map(widgets.map(({id, rect}) => [id, rect]));
        this.updateWidgets((current) =>
            current.map((widget) => {
                const rect = rects.get(widget.id);
                return rect
                    ? {...widget, ...widgetPlacement(rect, area)}
                    : widget;
            }),
        );
    }

    private updateWidgets(
        update: (widgets: WidgetInstanceConfig[]) => WidgetInstanceConfig[],
    ): void {
        this.store.update((current) => {
            const profile = current.profiles[current.activeProfile];
            return {
                ...current,
                profiles: {
                    ...current.profiles,
                    [current.activeProfile]: {
                        ...profile,
                        widgets: update(profile.widgets),
                    },
                },
            };
        });
        this.store.save();
    }
}
