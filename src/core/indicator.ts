import St from "gi://St";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import {Signals} from "./lifecycle.js";
import {RateLimitedLogger} from "./log.js";
import type {WidgetRegistry} from "./registry.js";

export interface IndicatorSettings {
    get_boolean(key: string): boolean;
    set_boolean(key: string, value: boolean): void;
    connect(signal: string, callback: () => void): number;
    disconnect(id: number): void;
}

export interface IndicatorActions {
    resetLayout(): void;
    openPreferences(): void;
    addWidget(type: string): void;
}

export class LumenIndicator {
    private button: PanelMenu.Button | null = null;
    private readonly settingsSignals = new Signals();
    private readonly logger = new RateLimitedLogger();

    constructor(
        private readonly settings: IndicatorSettings,
        private readonly actions: IndicatorActions,
        private readonly registry: WidgetRegistry,
    ) {}

    enable(): void {
        if (this.button) {
            return;
        }
        const {settings, actions} = this;
        const button = new PanelMenu.Button(0, "Lumen", false);
        this.button = button;
        button.add_child(
            new St.Icon({
                icon_name: "view-grid-symbolic",
                style_class: "system-status-icon",
            }),
        );
        const menu = button.menu;
        const editItem = new PopupMenu.PopupMenuItem(_("Arrange widgets…"));
        menu.addMenuItem(editItem);
        editItem.connect("activate", () =>
            this.logger.guard("indicator-edit", () => {
                if (!settings.get_boolean("edit-mode")) {
                    settings.set_boolean("edit-mode", true);
                }
            }),
        );

        const lockItem = new PopupMenu.PopupSwitchMenuItem(
            _("Lock layout"),
            settings.get_boolean("lock-layout"),
        );
        menu.addMenuItem(lockItem);
        lockItem.connect("toggled", (_item, active) =>
            this.logger.guard("indicator-lock", () => {
                if (settings.get_boolean("lock-layout") !== active) {
                    settings.set_boolean("lock-layout", active);
                }
            }),
        );
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const addAction = (
            label: string,
            icon: string,
            action: () => void,
        ): void => {
            const item = new PopupMenu.PopupImageMenuItem(label, icon);
            menu.addMenuItem(item);
            item.connect("activate", () =>
                this.logger.guard("indicator-action", action),
            );
        };
        addAction(
            _("Reset layout"),
            "view-refresh-symbolic",
            actions.resetLayout,
        );
        addAction(
            _("Open preferences"),
            "preferences-system-symbolic",
            actions.openPreferences,
        );
        for (const manifest of this.registry
            .list()
            .filter((item) => !item.experimental)) {
            addAction(
                _("Add %s").replace("%s", _(manifest.label)),
                manifest.icon,
                () => actions.addWidget(manifest.type),
            );
        }

        const syncVisibility = () => {
            button.visible = settings.get_boolean("show-panel-indicator");
        };
        this.connectSetting("changed::lock-layout", () =>
            lockItem.setToggleState(settings.get_boolean("lock-layout")),
        );
        this.connectSetting("changed::show-panel-indicator", syncVisibility);
        Main.panel.addToStatusArea("lumen-indicator", button);
        syncVisibility();
    }

    disable(): void {
        this.settingsSignals.disconnectAll();
        const button = this.button;
        this.button = null;
        button?.destroy();
    }

    private connectSetting(name: string, action: () => void): void {
        const id = this.settings.connect(name, () =>
            this.logger.guard(name, action),
        );
        this.settingsSignals.add({
            disconnect: () =>
                this.logger.guard("indicator-disconnect", () =>
                    this.settings.disconnect(id),
                ),
        });
    }
}
