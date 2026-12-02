import Gio from "gi://Gio";
import GLib from "gi://GLib";
import type {WidgetInstanceConfig} from "../lib/config.js";
import type {SharedTicker} from "../lib/ticker.js";
import {FileContentService} from "../services/file-content.js";
import {
    GioFileContentReader,
    GioFileMonitor,
    hasIOError,
    resolveWidgetFile,
} from "../services/gio-file-content.js";
import {GioPhotoSource} from "../services/gio-photos.js";
import {GioFileReader} from "../services/gio-reader.js";
import {createUPowerService} from "../services/gio-upower.js";
import {PhotosService} from "../services/photos.js";
import {SYSTEM_METRICS, SystemStatsService} from "../services/sysstats.js";
import {Disposables} from "./lifecycle.js";
import {RateLimitedLogger} from "./log.js";
import type {WidgetInstance} from "./registry.js";

interface Binding {
    signature: string;
    resources: Disposables;
}

export class WidgetSources {
    private readonly logger = new RateLimitedLogger();
    private readonly stats;
    private readonly files = new FileContentService(
        new GioFileContentReader(),
        new GioFileMonitor(),
        (error) => this.logger.warn("file-monitor", String(error)),
    );
    private readonly photos = new PhotosService(new GioPhotoSource());
    private readonly battery = createUPowerService();
    private readonly bindings = new Map<string, Binding>();

    constructor(ticker: SharedTicker) {
        this.stats = new SystemStatsService(new GioFileReader(), ticker);
    }

    configure(instance: WidgetInstance, config: WidgetInstanceConfig): void {
        const path = instance.updateContents
            ? resolveWidgetFile(config.type, config.config)
            : null;
        const roots = instance.updateEntries
            ? photoRoots(config.config.roots)
            : [];
        const signature = JSON.stringify([path, roots]);
        if (signature === this.bindings.get(config.id)?.signature) {
            return;
        }
        this.release(config.id);
        const resources = new Disposables();
        this.bindings.set(config.id, {signature, resources});
        const track = ({release}: {release(): void}) =>
            resources.add(() =>
                this.logger.guard("release-widget-source", release),
            );
        if (instance.updateSnapshot) {
            for (const metric of SYSTEM_METRICS) {
                track(
                    this.stats.acquire(metric, (snapshot) =>
                        this.logger.guard("widget-statistics", () =>
                            instance.updateSnapshot?.(snapshot, metric),
                        ),
                    ),
                );
            }
        }
        if (instance.updateContents && path) {
            track(
                this.files.acquire(
                    path,
                    (contents) =>
                        this.logger.guard("widget-file", () =>
                            instance.updateContents?.(contents),
                        ),
                    (error) =>
                        this.logger.guard("widget-file-error", () => {
                            if (
                                config.type === "todo" &&
                                hasIOError(error, Gio.IOErrorEnum.NOT_FOUND)
                            ) {
                                instance.updateContents?.("");
                            } else {
                                instance.showError?.();
                            }
                        }),
                ),
            );
        }
        if (instance.updateEntries) {
            if (roots.length) {
                track(
                    this.photos.acquire(
                        roots,
                        (entries) =>
                            this.logger.guard("widget-photos", () =>
                                instance.updateEntries?.(entries),
                            ),
                        {
                            onError: () =>
                                this.logger.guard("widget-photos-error", () =>
                                    instance.showError?.(),
                                ),
                        },
                    ),
                );
            } else {
                instance.updateEntries([]);
            }
        }
        if (instance.updateBattery) {
            track(
                this.battery.acquire((snapshot) =>
                    instance.updateBattery?.(snapshot),
                ),
            );
        }
    }

    release(id: string): void {
        this.bindings.get(id)?.resources.disposeAll();
        this.bindings.delete(id);
    }

    destroy(): void {
        for (const id of this.bindings.keys()) {
            this.release(id);
        }
        for (const service of [
            this.stats,
            this.files,
            this.photos,
            this.battery,
        ]) {
            this.logger.guard("destroy-widget-source", () => service.destroy());
        }
    }
}

function photoRoots(raw: unknown): string[] {
    if (Array.isArray(raw)) {
        return raw
            .flatMap((value) =>
                typeof value === "string" && value.trim() ? [value.trim()] : [],
            )
            .slice(0, 16);
    }
    return ["Pictures", "Downloads"].map((folder) =>
        GLib.build_filenamev([GLib.get_home_dir(), folder]),
    );
}
