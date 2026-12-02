import St from "./st.js";
import type {StyleOverrides, Theme} from "../core/theme.js";

export type GlassTier = 0 | 1;

export class Card {
    constructor(readonly actor: InstanceType<typeof St.Widget>) {
        actor.add_style_class_name("lm-card");
    }

    applyTheme(
        theme: Theme,
        tier: GlassTier = 0,
        style?: Partial<StyleOverrides>,
    ): void {
        const {border, text} = theme.palette;
        this.actor.remove_style_class_name(`lm-card-tier-${1 - tier}`);
        this.actor.add_style_class_name(`lm-card-tier-${tier}`);
        this.actor.set_style(
            `${theme.styleFor(style)} border-color: ${border}; color: ${text};`,
        );
    }

    destroy(): void {
        this.actor.destroy();
    }
}
