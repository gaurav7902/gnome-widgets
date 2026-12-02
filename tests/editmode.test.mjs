import assert from "node:assert/strict";
import {EditModeController} from "../dist/core/editmode.js";
import {EditModeSync} from "../dist/lib/edit-mode-sync.js";

const widgets = [
    {id: "a", rect: {x: 0, y: 0, w: 100, h: 100}},
    {id: "b", rect: {x: 300, y: 0, w: 100, h: 100}, locked: true},
];
const sync = new EditModeSync();
const calls = [];
const active = {enabled: true, locked: false, widgets};
for (let attempt = 0; attempt < 5; attempt += 1) {
    sync.apply(active, () => calls.push("enter"));
}
sync.apply({...active, widgets: [...widgets].reverse()}, () =>
    calls.push("enter"),
);
assert.deepEqual(calls, ["enter"]);
sync.apply({...active, locked: true}, () => calls.push("lock"));
sync.apply({...active, enabled: false}, () => calls.push("exit"));
assert.deepEqual(calls, ["enter", "lock", "exit"]);
assert.throws(() =>
    sync.apply(active, () => {
        throw new Error("failed");
    }),
);
sync.apply(active, () => calls.push("retry"));
assert.equal(calls.at(-1), "retry");
const commits = [];
const controller = new EditModeController({
    workArea: {x: 0, y: 0, w: 1000, h: 800},
    snapBackOnOverlap: true,
    onCommit: (value) => commits.push(value),
});

controller.enter(widgets);
assert.equal(controller.beginDrag("b"), false);
assert.equal(controller.beginDrag("a"), true);
assert.equal(controller.moveDrag({x: 300, y: 0, w: 100, h: 100}), false);
controller.endDrag();
const overlappingController = new EditModeController({
    workArea: {x: 0, y: 0, w: 1000, h: 800},
    snapBackOnOverlap: true,
});
overlappingController.enter([
    {id: "a", rect: {x: 0, y: 0, w: 100, h: 100}},
    {id: "c", rect: {x: 0, y: 0, w: 100, h: 100}},
]);
assert.equal(overlappingController.beginDrag("a"), true);
assert.equal(
    overlappingController.moveDrag({x: 120, y: 0, w: 100, h: 100}),
    true,
);
assert.equal(
    overlappingController.moveDrag({x: 130, y: 0, w: 100, h: 100}),
    true,
);
overlappingController.endDrag();
assert.equal(
    overlappingController.snapshot().find(({id}) => id === "a").rect.x,
    130,
);
assert.equal(controller.snapshot()[0].rect.x, 0);
assert.equal(controller.nudge("a", "right", true), true);
assert.equal(controller.snapshot()[0].rect.x, 10);
assert.equal(commits.length, 1);
assert.equal(controller.undo(), true);
assert.equal(controller.snapshot()[0].rect.x, 0);
assert.equal(controller.redo(), true);
assert.equal(controller.snapshot()[0].rect.x, 10);
assert.equal(controller.beginResize("a", "bottom-right"), true);
assert.equal(controller.moveResize(190, 120), true);
assert.equal(controller.snapshot()[0].rect.w, 290);
assert.equal(controller.snapshot()[0].sizeClass, "large");
controller.endDrag();
assert.equal(controller.guides("a").length > 0, true);
assert.equal(controller.handleKey("a", "Escape"), true);
assert.equal(controller.isActive, false);
controller.enter(widgets);
assert.equal(controller.remove("a"), true);
assert.equal(controller.snapshot().length, 1);
controller.exit();
assert.equal(controller.beginDrag("a"), false);
console.log("editmode tests passed");

const offsetArea = {x: 20, y: 10, w: 600, h: 500};
const constrained = new EditModeController({
    workArea: offsetArea,
    snapBackOnOverlap: true,
});
const left = {x: 60, y: 50, w: 160, h: 120};
constrained.enter([
    {id: "left", rect: left, minSize: {w: 140, h: 100}},
    {id: "locked-1", rect: {x: 400, y: 300, w: 120, h: 90}, locked: true},
    {id: "locked-2", rect: {x: 460, y: 330, w: 120, h: 90}, locked: true},
]);
assert.equal(constrained.beginResize("locked-1", "right"), false);
assert.equal(constrained.beginResize("left", "top-left"), true);
assert.equal(constrained.moveResize(-200, -100), true);
constrained.endDrag();
assert.deepEqual(constrained.snapshot()[0].rect, {
    x: 20,
    y: 10,
    w: 200,
    h: 160,
});
assert.equal(constrained.beginResize("left", "top-left"), true);
assert.equal(constrained.moveResize(300, 300), true);
constrained.endDrag();
assert.deepEqual(constrained.snapshot()[0].rect, {
    x: 80,
    y: 70,
    w: 140,
    h: 100,
});
assert.equal(constrained.undo(), true);
assert.deepEqual(constrained.snapshot()[0].rect, {
    x: 20,
    y: 10,
    w: 200,
    h: 160,
});
