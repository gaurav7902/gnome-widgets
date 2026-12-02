import Clutter from "gi://Clutter";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {ResizeHandle} from "../lib/edit.js";
import St from "../ui/st.js";
import type {EditableWidget} from "./editmode.js";
import type {Palette} from "./theme.js";

const positions: Record<ResizeHandle, [number, number]> = {
    "top-left": [0, 0],
    top: [0.5, 0],
    "top-right": [1, 0],
    right: [1, 0.5],
    "bottom-right": [1, 1],
    bottom: [0.5, 1],
    "bottom-left": [0, 1],
    left: [0, 0.5],
};
const labels: Record<ResizeHandle, string> = {
    "top-left": "Resize from top left",
    top: "Resize from top",
    "top-right": "Resize from top right",
    right: "Resize from right",
    "bottom-right": "Resize from bottom right",
    bottom: "Resize from bottom",
    "bottom-left": "Resize from bottom left",
    left: "Resize from left",
};

export interface OverlayPress {
    id: string;
    handle?: ResizeHandle;
    point: [number, number];
}

type Actor = InstanceType<typeof St.Widget>;

export class EditOverlay {
    private readonly layer = new St.Widget({
        style_class: "lm-edit-overlay",
        reactive: false,
    });
    private readonly frames = new Map<string, Outline>();
    private mounted = false;

    constructor(private readonly press: (input: OverlayPress) => boolean) {}

    update(widgets: readonly EditableWidget[], palette: Palette): void {
        const present = new Set(widgets.map(({id}) => id));
        for (const [id, frame] of this.frames) {
            if (!present.has(id)) {
                frame.root.destroy();
                this.frames.delete(id);
            }
        }
        for (const widget of widgets) {
            let frame = this.frames.get(widget.id);
            if (!frame) {
                frame = new Outline(widget.id, this.press);
                frame.update(widget, palette);
                this.layer.add_child(frame.root);
                this.frames.set(widget.id, frame);
            } else {
                frame.update(widget, palette);
            }
        }
        if (!this.mounted) {
            Main.layoutManager.addChrome(this.layer, {trackFullscreen: true});
            this.mounted = true;
        }
    }

    destroy(): void {
        this.frames.clear();
        this.layer.destroy();
    }
}

class Outline {
    readonly root = new St.Widget({style_class: "lm-edit-outline"});
    private readonly grip = new St.BoxLayout({
        style_class: "lm-edit-grip",
        reactive: true,
        accessible_name: _("Move widget"),
    });
    private readonly label = new St.Label();
    private readonly lock = new St.Icon({
        icon_name: "changes-prevent-symbolic",
        icon_size: 12,
    });
    private readonly handles = new Map<ResizeHandle, Actor>();

    constructor(id: string, press: (input: OverlayPress) => boolean) {
        this.grip.add_child(this.lock);
        this.grip.add_child(this.label);
        this.root.add_child(this.grip);
        const bind = (actor: Actor, handle?: ResizeHandle) => {
            actor.connect("button-press-event", (_actor, event) => {
                if (event.get_button() !== Clutter.BUTTON_PRIMARY) {
                    return Clutter.EVENT_PROPAGATE;
                }
                return press({id, handle, point: event.get_coords()});
            });
        };
        bind(this.grip);
        for (const name of Object.keys(positions) as ResizeHandle[]) {
            const handle = new St.Widget({
                style_class: `lm-edit-handle lm-edit-handle-${name}`,
                reactive: true,
                accessible_name: _(labels[name]),
            });
            this.handles.set(name, handle);
            this.root.add_child(handle);
            bind(handle, name);
        }
    }

    update(
        widget: EditableWidget,
        {accent, accentText, border, surface, text}: Palette,
    ): void {
        const locked = widget.locked === true;
        const {x, y, w, h} = widget.rect;
        this.root.set_position(x, y);
        this.root.set_size(w, h);
        const line = locked ? border : accent;
        this.root.set_style(`border-color: ${line};`);
        this.grip.set_position(14, 7);
        this.grip.reactive = !locked;
        this.grip.set_style(
            `background-color: ${locked ? surface : accent}; color: ${locked ? text : accentText};`,
        );
        this.lock.visible = locked;
        this.label.set_text(`${Math.round(w)} × ${Math.round(h)}`);
        for (const [name, actor] of this.handles) {
            const [rx, ry] = positions[name];
            actor.visible = !locked && widget.resizable !== false;
            actor.set_position(
                Math.round((w - 12) * rx),
                Math.round((h - 12) * ry),
            );
            actor.set_size(12, 12);
            actor.set_style(
                `background-color: ${accent}; border-color: ${surface};`,
            );
        }
    }
}
