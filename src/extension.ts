import {Extension} from "resource:///org/gnome/shell/extensions/extension.js";
import {ThemeService} from "./core/theme-service.js";
import {Canvas} from "./core/canvas.js";
import {WidgetRuntime} from "./core/runtime.js";
import {EditKeybinding} from "./core/keybinding.js";
import {LumenIndicator} from "./core/indicator.js";
import {WidgetRegistry} from "./core/registry.js";
import {widgetDefinitions} from "./widgets/index.js";
import {resetSessionState} from "./core/session.js";
import {RateLimitedLogger} from "./core/log.js";

export default class LumenExtension extends Extension {
    private theme: ThemeService | null = null;
    private canvas: Canvas | null = null;
    private runtime: WidgetRuntime | null = null;
    private keybinding: EditKeybinding | null = null;
    private indicator: LumenIndicator | null = null;
    private readonly logger = new RateLimitedLogger();

    enable(): void {
        if (this.canvas !== null) {
            return;
        }
        try {
            const settings = this.getSettings();
            resetSessionState(settings);

            this.canvas = new Canvas();
            this.canvas.enable();

            this.theme = new ThemeService();
            this.theme.enable(settings);
            this.runtime = new WidgetRuntime(this.canvas, settings, this.theme);
            this.runtime.enable();

            this.indicator = new LumenIndicator(
                settings,
                {
                    resetLayout: () => this.runtime?.resetLayout(),
                    openPreferences: () =>
                        this.logger.guard("open-preferences", () =>
                            this.openPreferences(),
                        ),
                    addWidget: (type) => this.runtime?.addWidget(type),
                },
                new WidgetRegistry(widgetDefinitions),
            );
            this.indicator.enable();

            this.keybinding = new EditKeybinding(settings, () =>
                this.logger.guard("keybinding-edit", () => {
                    if (!settings.get_boolean("edit-mode")) {
                        settings.set_boolean("edit-mode", true);
                    }
                }),
            );
            this.keybinding.enable();
        } catch (error) {
            this.logger.warn("enable", String(error));
            this.disable();
        }
    }

    disable(): void {
        const {keybinding, indicator, runtime, canvas, theme} = this;
        this.runtime = null;
        this.keybinding = null;
        this.indicator = null;
        this.canvas = null;
        this.theme = null;

        for (const component of [
            keybinding,
            indicator,
            runtime,
            canvas,
            theme,
        ]) {
            try {
                component?.disable();
            } catch (error) {
                this.logger.warn("disable", String(error));
            }
        }
        if (canvas) {
            try {
                resetSessionState(this.getSettings());
            } catch (error) {
                this.logger.warn("reset-session", String(error));
            }
        }
    }
}
