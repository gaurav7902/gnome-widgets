import Gio from "gi://Gio";
import {Signals} from "./lifecycle.js";
import {RateLimitedLogger} from "./log.js";
import {Theme, validateStyleOverrides, type ColorScheme} from "./theme.js";
import type {GlassTier} from "../ui/card.js";

interface ThemeSettings {
    get_string(key: string): string;
    get_boolean(key: string): boolean;
    get_int(key: string): number;
    get_double(key: string): number;
    connect(signal: string, callback: () => void): number;
    disconnect(id: number): void;
}

export interface WidgetTheme {
    readonly current: Theme;
    readonly tier: GlassTier;
    subscribe(listener: () => void): () => void;
}

export class ThemeService implements WidgetTheme {
    current = new Theme();
    tier: GlassTier = 1;
    private readonly signals = new Signals();
    private readonly listeners = new Set<() => void>();
    private readonly logger = new RateLimitedLogger();
    private signature = "";

    enable(settings: ThemeSettings): void {
        const schema = Gio.SettingsSchemaSource.get_default()?.lookup(
            "org.gnome.desktop.interface",
            true,
        );
        const desktop = schema
            ? new Gio.Settings({settings_schema: schema})
            : null;
        const schemeKey = "color-scheme";
        const accentKey = "accent-color";
        const hasScheme = schema?.has_key(schemeKey);
        const hasAccent = schema?.has_key(accentKey);
        const refresh = () => {
            const scheme: ColorScheme =
                hasScheme && desktop?.get_string(schemeKey) === "prefer-light"
                    ? "light"
                    : "dark";
            const preset =
                validateStyleOverrides({
                    palette: settings.get_string("theme-preset"),
                }).palette ?? "system";
            const accent =
                settings.get_string("accent-override").trim() ||
                (hasAccent && settings.get_boolean("follow-system-accent")
                    ? desktop?.get_string(accentKey)
                    : undefined);
            const tier: GlassTier =
                settings.get_int("glass-tier") === 0 ? 0 : 1;
            const radius = settings.get_int("corner-radius");
            const opacity = settings.get_double("global-opacity");
            const signature = JSON.stringify([
                scheme,
                accent,
                preset,
                tier,
                radius,
                opacity,
            ]);
            if (signature === this.signature) {
                return;
            }
            this.signature = signature;
            this.tier = tier;
            this.current = new Theme(scheme, accent, preset, undefined, {
                radius,
                opacity,
            });
            for (const listener of this.listeners) {
                this.logger.guard("apply-theme", listener);
            }
        };
        const connect = (
            source: Pick<ThemeSettings, "connect" | "disconnect">,
            key: string,
        ) => {
            const id = source.connect(`changed::${key}`, () =>
                this.logger.guard("read-theme", refresh),
            );
            this.signals.add({
                disconnect: () =>
                    this.logger.guard("disconnect-theme", () =>
                        source.disconnect(id),
                    ),
            });
        };
        for (const key of [
            "theme-preset",
            "glass-tier",
            "corner-radius",
            "global-opacity",
            "follow-system-accent",
            "accent-override",
        ]) {
            connect(settings, key);
        }
        if (desktop && hasScheme) {
            connect(desktop, schemeKey);
        }
        if (desktop && hasAccent) {
            connect(desktop, accentKey);
        }
        refresh();
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    disable(): void {
        this.signals.disconnectAll();
        this.listeners.clear();
        this.signature = "";
    }
}
