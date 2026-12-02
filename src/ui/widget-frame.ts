import Clutter from "gi://Clutter";
import St from "./st.js";
import Pango from "gi://Pango";
import type {WidgetTheme} from "../core/theme-service.js";
import {Theme, validateStyleOverrides} from "../core/theme.js";
import type {WidgetStyle} from "../lib/config.js";
import {Card, type GlassTier} from "./card.js";

interface FrameOptions {
    theme: WidgetTheme;
    tier?: GlassTier;
    style: WidgetStyle;
    title: string;
    icon: string;
    className: string;
}

export function createWidgetFrame(options: FrameOptions) {
    const root = new St.BoxLayout({
        orientation: Clutter.Orientation.VERTICAL,
        style_class: `lm-widget-frame ${options.className}`,
        clip_to_allocation: true,
        reactive: false,
    });
    const header = new St.BoxLayout({style_class: "lm-widget-header"});
    const icon = new St.Icon({
        icon_name: options.icon,
        icon_size: 14,
        style_class: "lm-widget-icon",
        y_align: Clutter.ActorAlign.CENTER,
    });
    const caption = new St.Label({
        text: options.title,
        style_class: "lm-widget-caption",
        y_align: Clutter.ActorAlign.CENTER,
    });
    caption.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    const body = new St.BoxLayout({
        orientation: Clutter.Orientation.VERTICAL,
        style_class: "lm-widget-body",
        clip_to_allocation: true,
        y_expand: true,
    });
    header.add_child(icon);
    header.add_child(caption);
    root.add_child(header);
    root.add_child(body);

    const card = new Card(root);
    let style = options.style;
    let palette: Theme;
    const refresh = () => {
        const global = options.theme.current;
        const preset = validateStyleOverrides(style).palette;
        palette =
            preset && preset !== global.preset
                ? new Theme(
                      global.scheme,
                      global.accentName,
                      preset,
                      undefined,
                      global.style,
                  )
                : global;
        const tier = options.tier ?? options.theme.tier;
        const radius =
            style.radius === 20 ? palette.style.radius : style.radius;
        const opacity =
            (style.opacity ?? 1) *
            (palette.style.opacity ?? 1) *
            (tier === 1 ? 0.88 : 1);
        card.applyTheme(palette, tier, {radius, opacity});
        icon.set_style(`color: ${palette.palette.accent};`);
        caption.set_style(
            `color: ${palette.palette.textDim}; font-size: ${Math.round(11 * style.textScale)}px;`,
        );
    };
    refresh();
    const unsubscribe = options.theme.subscribe(refresh);

    return {
        root,
        header,
        body,
        caption,
        icon,
        get theme() {
            return palette;
        },
        updateStyle(next: WidgetStyle) {
            if (JSON.stringify(style) !== JSON.stringify(next)) {
                style = next;
                refresh();
            }
        },
        destroy() {
            unsubscribe();
            card.destroy();
        },
    };
}
