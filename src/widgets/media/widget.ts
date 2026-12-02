import {gettext as _} from "resource:///org/gnome/shell/extensions/extension.js";
import type {WidgetContext, WidgetInstance} from "../../core/registry.js";
import St from "../../ui/st.js";
import {createWidgetFrame} from "../../ui/widget-frame.js";
import {manifest} from "./manifest.js";

export function create({theme, config}: WidgetContext): WidgetInstance {
    const frame = createWidgetFrame({
        theme,
        style: config.style,
        title: _(manifest.label),
        icon: manifest.icon,
        className: "lm-media",
    });
    frame.body.add_child(new St.Label({text: _("No media playing")}));
    return {
        actor: frame.root,
        update: (next) => frame.updateStyle(next.style),
        destroy: () => frame.destroy(),
    };
}
