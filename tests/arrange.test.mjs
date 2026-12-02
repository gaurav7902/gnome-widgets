import assert from "node:assert/strict";
import {arrangeWidgets, findFreeSlot} from "../dist/lib/arrange.js";
import {normalisedToPixels, overlaps} from "../dist/lib/layout.js";
import {widgetDefinitions} from "../dist/widgets/index.js";

function assertLayout(result, area, gap = 0) {
    const {placed, overflow} = result;
    const origins = new Set();
    for (const {rect} of [...placed, ...overflow]) {
        assert.ok(rect.x >= area.x && rect.y >= area.y);
        assert.ok(rect.x + rect.w <= area.x + area.w);
        assert.ok(rect.y + rect.h <= area.y + area.h);
        const origin = JSON.stringify([rect.x, rect.y]);
        assert.ok(!origins.has(origin), `Repeated position ${origin}`);
        origins.add(origin);
    }
    for (const [index, {rect}] of placed.entries()) {
        assert.ok(
            placed
                .slice(index + 1)
                .every((other) => !overlaps(rect, other.rect, gap)),
        );
    }
}

const mixedArea = {x: 0, y: 0, w: 500, h: 268};
const mixed = [100, 100, 320].map((w, index) => ({
    id: String(index),
    size: {w, h: 110},
}));
const mixedResult = arrangeWidgets(mixed, mixedArea);
assert.deepEqual(mixedResult.overflow, []);
assert.equal(mixedResult.placed[0].rect.x + 100, 484);
assert.equal(mixedResult.placed[2].rect.x + 320, 372);
assertLayout(mixedResult, mixedArea, 12);

const manifests = widgetDefinitions.map(({manifest}) => manifest);
const items = Array.from({length: 12}, (_, index) => {
    const {defaultSize, minSize} = manifests[index % manifests.length];
    return {id: String(index), size: defaultSize, minSize};
});
for (const [w, h] of [
    [1366, 768],
    [1920, 1080],
    [3840, 2160],
    [768, 1366],
]) {
    const area = {x: -80, y: 20, w, h};
    const result = arrangeWidgets(items, area);
    assert.deepEqual(result.overflow, []);
    assert.deepEqual(
        result.placed.map(({id}) => id),
        items.map(({id}) => id),
    );
    assert.deepEqual(result, arrangeWidgets(items, area));
    assertLayout(result, area, 12);
    const secondReset = items.map((item, index) => ({
        ...item,
        size: result.placed[index].rect,
    }));
    assert.deepEqual(result, arrangeWidgets(secondReset, area));
}

const snapArea = {x: 0, y: 0, w: 500, h: 350};
const snapped = arrangeWidgets(mixed, snapArea, {margin: 20, gap: 8, snap: 10});
assertLayout(snapped, snapArea, 8);
assert.ok(snapped.placed.every(({rect}) => (rect.y - 20) % 10 === 0));

const smallArea = {x: 32, y: 20, w: 280, h: 260};
const small = new Array(6).fill(null).map((_, index) => ({
    id: String(index),
    size: {w: 300, h: 220},
    minSize: {w: 160, h: 100},
}));
const shrunk = arrangeWidgets(small.slice(0, 2), smallArea);
assert.deepEqual(shrunk.overflow, []);
assert.ok(shrunk.placed.every(({rect}) => rect.w >= 160 && rect.h >= 100));
const packed = arrangeWidgets(small, smallArea);
assert.ok(packed.overflow.length > 0);
assert.equal(packed.placed.length + packed.overflow.length, small.length);
assertLayout(packed, smallArea, 12);

let seed = 0x48;
for (let trial = 0; trial < 30; trial += 1) {
    const area = {x: -18, y: 70, w: 1920, h: 1080};
    const shuffled = items.map((item) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return {...item, size: {w: 120 + (seed % 180), h: 110 + (seed % 120)}};
    });
    const result = arrangeWidgets(shuffled, area);
    assert.equal(result.overflow.length, 0);
    assert.deepEqual(result, arrangeWidgets(shuffled, area));
    assertLayout(result, area, 12);
}

const area = {x: -200, y: 100, w: 300, h: 230};
const size = {w: 100, h: 100};
const occupied = [{x: -200, y: 100, w: 130, h: 230}];
const gap = 16;
const first = normalisedToPixels(findFreeSlot(occupied, size, area, gap), area);
assert.ok(first.x + size.w <= area.x + area.w);
assert.ok(!occupied.some((rect) => overlaps({...first, ...size}, rect, gap)));

const full = [{...area}];
const fallback = normalisedToPixels(findFreeSlot(full, size, area, gap), area);
assert.ok(fallback.x > area.x || fallback.y > area.y);
assert.ok(fallback.x + size.w <= area.x + area.w);
assert.ok(fallback.y + size.h <= area.y + area.h);
const nextFallback = normalisedToPixels(
    findFreeSlot([...full, {...fallback, ...size}], size, area, gap),
    area,
);
assert.notDeepEqual(nextFallback, fallback);
assert.deepEqual(findFreeSlot([], size, {x: 0, y: 0, w: 0, h: 0}), {
    x: 0,
    y: 0,
});

console.log("arrange tests passed");
