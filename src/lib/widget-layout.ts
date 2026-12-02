import {arrangeWidgets} from "./arrange.js";
import type {WidgetInstanceConfig} from "./config.js";
import {
    clampRect,
    normalisedToPixels,
    pixelsToNormalised,
    rectFromAnchor,
    type Rect,
    type Size,
    type WorkArea,
} from "./layout.js";

interface WidgetSizing {
    defaultSize?: Size;
    minSize?: Size;
}

const defaultMinimum = {w: 100, h: 80};

export function resetWidgetRects(
    widgets: readonly Pick<WidgetInstanceConfig, "id" | "type" | "size">[],
    area: WorkArea,
    sizingFor: (type: string) => WidgetSizing | undefined,
): {id: string; rect: Rect}[] {
    const items = widgets.map(({id, type, size}) => {
        const sizing = sizingFor(type);
        return {
            id,
            size: sizing?.defaultSize ?? size,
            minSize: sizing?.minSize ?? defaultMinimum,
        };
    });
    const {placed, overflow} = arrangeWidgets(items, area);
    return [...placed, ...overflow];
}

export function widgetRect(
    widget: Pick<WidgetInstanceConfig, "anchor" | "pos" | "size">,
    area: WorkArea,
    minimum = defaultMinimum,
): Rect {
    const size = {
        w: Math.max(widget.size.w, minimum.w),
        h: Math.max(widget.size.h, minimum.h),
    };
    const position = normalisedToPixels(widget.pos, area);
    return clampRect(rectFromAnchor(widget.anchor, position, size), area);
}

export function widgetPlacement(
    rect: Rect,
    area: WorkArea,
): Pick<WidgetInstanceConfig, "anchor" | "pos" | "size"> {
    return {
        anchor: "top-left",
        pos: pixelsToNormalised(rect, area),
        size: {w: rect.w, h: rect.h},
    };
}
