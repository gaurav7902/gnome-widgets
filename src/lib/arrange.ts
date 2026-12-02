import {
    clampRect,
    collides,
    pixelsToNormalised,
    type Point,
    type Rect,
    type Size,
    type WorkArea,
} from "./layout.js";

export interface ArrangeItem {
    id: string;
    size: Size;
    minSize?: Size;
}

interface Placement {
    id: string;
    rect: Rect;
}

export interface ArrangeResult {
    placed: Placement[];
    overflow: Placement[];
}

export interface ArrangeOptions {
    gap?: number;
    margin?: number;
    snap?: number;
}

export function arrangeWidgets(
    items: readonly ArrangeItem[],
    area: WorkArea,
    {gap = 12, margin = 16, snap = 0}: ArrangeOptions = {},
): ArrangeResult {
    const insetX = Math.min(margin, Math.max(0, (area.w - 1) / 2));
    const insetY = Math.min(margin, Math.max(0, (area.h - 1) / 2));
    const inner = {
        x: area.x + insetX,
        y: area.y + insetY,
        w: area.w - 2 * insetX,
        h: area.h - 2 * insetY,
    };

    let best = packColumns(items, inner, gap, snap, 1);
    // Keep the default layout whenever it fits. Try successively smaller sizes
    // only when that places additional widgets inside the available columns.
    for (const scale of [0.75, 0.5, 0.25, 0]) {
        if (best.remaining.length === 0) {
            break;
        }
        const candidate = packColumns(items, inner, gap, snap, scale);
        if (candidate.remaining.length < best.remaining.length) {
            best = candidate;
        }
    }

    const occupied = best.placed.map(({rect}) => rect);
    const overflow = best.remaining.map((item) => {
        const minimum = item.minSize ?? item.size;
        const rect = staggeredRect(minimum, area, occupied);
        occupied.push(rect);
        return {id: item.id, rect};
    });
    return {placed: best.placed, overflow};
}

function packColumns(
    items: readonly ArrangeItem[],
    area: WorkArea,
    gap: number,
    snap: number,
    scale: number,
): {placed: Placement[]; remaining: ArrangeItem[]} {
    const step = snap > 0 && Number.isFinite(snap) ? snap : 1;
    const advance = (span: number) => Math.ceil((span + gap) / step) * step;
    const placed: Placement[] = [];
    const remaining: ArrangeItem[] = [];
    let right = area.x + area.w;
    let top = area.y;
    let columnWidth = 0;

    for (const item of items) {
        const minSize = item.minSize ?? item.size;
        const w = Math.round(
            minSize.w + Math.max(0, item.size.w - minSize.w) * scale,
        );
        const h = Math.round(
            minSize.h + Math.max(0, item.size.h - minSize.h) * scale,
        );
        const wraps = top + h > area.y + area.h;
        const nextRight =
            wraps && columnWidth > 0 ? right - advance(columnWidth) : right;
        const nextTop = wraps ? area.y : top;
        if (nextRight - w < area.x || nextTop + h > area.y + area.h) {
            remaining.push(item);
            continue;
        }
        columnWidth = wraps ? w : Math.max(columnWidth, w);
        right = nextRight;
        top = nextTop + advance(h);
        placed.push({id: item.id, rect: {x: right - w, y: nextTop, w, h}});
    }
    return {placed, remaining};
}

export function findFreeSlot(
    existing: readonly Rect[],
    size: Size,
    area: WorkArea,
    gap = 16,
): Point {
    const bounds = clampRect({x: area.x, y: area.y, ...size}, area);
    const right = area.x + area.w - bounds.w;
    const bottom = area.y + area.h - bounds.h;
    const left = Math.min(right, area.x + gap);
    const top = Math.min(bottom, area.y + gap);

    // A free rectangle can slide left and up until it touches the search
    // boundary or an occupied edge. Include both the inset and outer edges.
    const xs = [left, area.x, ...existing.map(({x, w}) => x + w + gap)];
    const ys = [top, area.y, ...existing.map(({y, h}) => y + h + gap)];
    for (const y of new Set(ys)) {
        if (y < area.y || y > bottom) {
            continue;
        }
        for (const x of new Set(xs)) {
            if (x < area.x || x > right) {
                continue;
            }
            const rect = {...bounds, x, y};
            if (!collides(rect, existing, gap)) {
                return pixelsToNormalised(rect, area);
            }
        }
    }

    return pixelsToNormalised(staggeredRect(size, area, existing), area);
}

function staggeredRect(
    size: Size,
    area: WorkArea,
    occupied: readonly Rect[],
): Rect {
    const rect = clampRect({x: area.x, y: area.y, ...size}, area);
    const spareX = Math.floor(area.w - rect.w);
    const spareY = Math.floor(area.h - rect.h);
    const origin = ({x, y}: Point) => `${Math.round(x)},${Math.round(y)}`;
    const origins = new Set(occupied.map(origin));
    const candidates = Math.max(spareX, spareY);
    const step = 24;

    for (let offset = step; offset <= candidates + step; offset += step) {
        const next = {
            ...rect,
            x: rect.x + Math.min(offset, spareX),
            y: rect.y + Math.min(offset, spareY),
        };
        if (!origins.has(origin(next))) {
            return next;
        }
    }

    for (let y = 0; y <= spareY; y += 1) {
        for (let x = 0; x <= spareX; x += 1) {
            const next = {...rect, x: rect.x + x, y: rect.y + y};
            if (!origins.has(origin(next))) {
                return next;
            }
        }
    }
    // A work-area-sized rectangle has only one possible in-bounds origin.
    return rect;
}
