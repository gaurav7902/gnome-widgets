import Clutter from "gi://Clutter";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type ClutterTypes from "@girs/clutter-14/clutter-14";
import type {Rect, WorkArea} from "../lib/layout.js";
import St from "../ui/st.js";
import {EditOverlay, type OverlayPress} from "./edit-overlay.js";
import {EditModeController, type EditableWidget} from "./editmode.js";
import {Signals} from "./lifecycle.js";
import {RateLimitedLogger} from "./log.js";
import type {WidgetTheme} from "./theme-service.js";

declare const global: {stage: ClutterTypes.Stage};

export interface EditModeActions {
    commit(widgets: readonly EditableWidget[]): void;
    preview(widgets: readonly EditableWidget[]): void;
    close(): void;
    defaultLayout(): readonly EditableWidget[];
}

export class EditModeIntegration {
    private readonly controller: EditModeController;
    private readonly stageSignals = new Signals();
    private readonly sessionSignals = new Signals();
    private readonly logger = new RateLimitedLogger();
    private overlay: EditOverlay | null = null;
    private toolbar: InstanceType<typeof St.BoxLayout> | null = null;
    private gesture: {input: OverlayPress; rect: Rect} | null = null;
    private baseline: EditableWidget[] = [];
    private selected: string | null = null;

    constructor(
        private readonly getWorkArea: () => WorkArea,
        private readonly actions: EditModeActions,
        private readonly theme: WidgetTheme,
    ) {
        this.controller = new EditModeController({
            get workArea() {
                return getWorkArea();
            },
            gap: 0,
            snapBackOnOverlap: true,
            onChange: (widgets) => this.render(widgets),
            onCommit: (widgets) => actions.commit(widgets),
        });
    }

    enter(widgets: readonly EditableWidget[]): void {
        this.finishGesture(false);
        this.controller.enter(widgets);
        this.baseline = this.controller.snapshot();
        if (this.overlay) {
            this.render(widgets);
            this.positionToolbar();
            return;
        }
        try {
            this.overlay = new EditOverlay((input) =>
                this.guarded("edit-press", () => this.beginGesture(input)),
            );
            this.render(widgets);
            this.createToolbar();
            this.connectSession();
        } catch (error) {
            this.exit();
            throw error;
        }
    }

    exit(): void {
        try {
            this.finishGesture(false);
            this.controller.exit();
        } finally {
            this.sessionSignals.disconnectAll();
            const {overlay, toolbar} = this;
            this.overlay = null;
            this.toolbar = null;
            this.logger.guard("edit-destroy-overlay", () => overlay?.destroy());
            this.logger.guard("edit-destroy-toolbar", () => toolbar?.destroy());
            this.baseline = [];
            this.selected = null;
        }
    }

    destroy(): void {
        this.exit();
    }

    private connectSession(): void {
        this.track(
            this.sessionSignals,
            global.stage,
            global.stage.connect(
                "key-press-event",
                (_stage, event: ClutterTypes.Event) =>
                    this.guarded("edit-key", () => this.onKey(event)),
            ),
        );
        this.track(
            this.sessionSignals,
            Main.overview,
            Main.overview.connect("showing", () =>
                this.logger.guard("edit-overview", () => this.actions.close()),
            ),
        );
        this.track(
            this.sessionSignals,
            Main.sessionMode,
            Main.sessionMode.connect("updated", () =>
                this.logger.guard("edit-session-lock", () => {
                    if (Main.sessionMode.isLocked) {
                        this.actions.close();
                    }
                }),
            ),
        );
        this.sessionSignals.add({
            disconnect: this.theme.subscribe(() =>
                this.render(this.controller.snapshot()),
            ),
        });
    }

    private beginGesture(input: OverlayPress): boolean {
        const widget = this.controller
            .snapshot()
            .find(({id}) => id === input.id);
        if (!widget || this.gesture) {
            return false;
        }
        this.selected = widget.id;
        const started = input.handle
            ? this.controller.beginResize(input.id, input.handle)
            : this.controller.beginDrag(input.id);
        if (!started) {
            return false;
        }
        this.gesture = {input, rect: widget.rect};
        try {
            const id = global.stage.connect(
                "captured-event",
                (_stage, event: ClutterTypes.Event) => {
                    try {
                        return this.onCaptured(event);
                    } catch (error) {
                        this.logger.warn("edit-gesture", String(error));
                        this.finishGesture(false);
                        return false;
                    }
                },
            );
            this.track(this.stageSignals, global.stage, id);
        } catch (error) {
            this.finishGesture(false);
            throw error;
        }
        return true;
    }

    private onCaptured(event: ClutterTypes.Event): boolean {
        if (!this.gesture) {
            return false;
        }
        if (
            event.type() === Clutter.EventType.BUTTON_RELEASE &&
            event.get_button() === Clutter.BUTTON_PRIMARY
        ) {
            this.finishGesture(true);
            return true;
        }
        if (event.type() !== Clutter.EventType.MOTION) {
            return false;
        }
        const {input, rect} = this.gesture;
        const [x, y] = event.get_coords();
        const dx = x - input.point[0];
        const dy = y - input.point[1];
        if (input.handle) {
            this.controller.moveResize(dx, dy);
        } else {
            this.controller.moveDrag({...rect, x: rect.x + dx, y: rect.y + dy});
        }
        return true;
    }

    private finishGesture(commit: boolean): void {
        this.gesture = null;
        try {
            if (commit) {
                this.controller.endDrag();
            } else {
                this.controller.cancelGesture();
            }
        } finally {
            this.stageSignals.disconnectAll();
        }
    }

    private onKey(event: ClutterTypes.Event): boolean {
        const key = event.get_key_symbol();
        if (key === Clutter.KEY_Escape) {
            this.actions.close();
            return true;
        }
        if (this.gesture) {
            return false;
        }
        const shift =
            (event.get_state() & Clutter.ModifierType.SHIFT_MASK) !== 0;
        if (
            key === Clutter.KEY_z &&
            event.get_state() & Clutter.ModifierType.CONTROL_MASK
        ) {
            return shift ? this.controller.redo() : this.controller.undo();
        }
        const widget =
            this.selected ??
            this.controller.snapshot().find((item) => !item.locked)?.id;
        const direction = (
            {
                [Clutter.KEY_Left]: "left",
                [Clutter.KEY_Right]: "right",
                [Clutter.KEY_Up]: "up",
                [Clutter.KEY_Down]: "down",
            } as const
        )[key];
        return widget && direction
            ? this.controller.nudge(widget, direction, shift)
            : false;
    }

    private render(widgets: readonly EditableWidget[]): void {
        this.overlay?.update(widgets, this.theme.current.palette);
        this.actions.preview(widgets);
        const {surface, text, border} = this.theme.current.palette;
        this.toolbar?.set_style(
            `background-color: ${surface}; color: ${text}; border-color: ${border};`,
        );
    }

    private createToolbar(): void {
        const toolbar = new St.BoxLayout({
            style_class: "lm-edit-toolbar",
            reactive: true,
            can_focus: true,
        });
        this.toolbar = toolbar;
        toolbar.add_child(
            new St.Label({
                text: _("Arrange widgets"),
                y_align: Clutter.ActorAlign.CENTER,
                x_expand: true,
            }),
        );
        const add = (label: string, styleClass: string, action: () => void) => {
            const button = new St.Button({
                label,
                style_class: `button lm-edit-action ${styleClass}`,
                reactive: true,
                can_focus: true,
            });
            button.connect("clicked", () =>
                this.logger.guard("edit-toolbar", action),
            );
            toolbar.add_child(button);
        };
        add(_("Undo"), "lm-edit-undo", () => {
            this.controller.undo();
        });
        add(_("Redo"), "lm-edit-redo", () => {
            this.controller.redo();
        });
        add(_("Revert"), "lm-edit-secondary lm-edit-revert", () =>
            this.restore(this.baseline),
        );
        add(_("Default layout"), "lm-edit-secondary lm-edit-default", () =>
            this.restore(this.actions.defaultLayout()),
        );
        add(_("Cancel"), "lm-edit-cancel", () => {
            this.restore(this.baseline);
            this.actions.close();
        });
        add(_("Save layout"), "lm-edit-save", () => {
            this.finishGesture(true);
            this.actions.close();
        });
        this.render(this.controller.snapshot());
        this.positionToolbar();
        Main.layoutManager.addChrome(toolbar, {trackFullscreen: true});
        toolbar.grab_key_focus();
    }

    private restore(widgets: readonly EditableWidget[]): void {
        this.finishGesture(false);
        this.controller.enter(widgets);
        this.render(widgets);
        this.actions.commit(widgets);
    }

    private positionToolbar(): void {
        const {x, y, w} = this.getWorkArea();
        const width = Math.min(700, Math.max(1, w - 20));
        this.toolbar?.set_size(width, 48);
        this.toolbar?.set_position(x + Math.floor((w - width) / 2), y + 8);
    }

    private track(
        signals: Signals,
        emitter: {disconnect(id: number): void},
        id: number,
    ): void {
        signals.add({
            disconnect: () =>
                this.logger.guard("edit-disconnect", () =>
                    emitter.disconnect(id),
                ),
        });
    }

    private guarded(key: string, handler: () => boolean): boolean {
        try {
            return handler();
        } catch (error) {
            this.logger.warn(key, String(error));
            return false;
        }
    }
}
