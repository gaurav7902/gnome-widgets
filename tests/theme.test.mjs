import assert from "node:assert/strict";
import {
    contrastRatio,
    Theme,
    presetPalette,
    validateStyleOverrides,
} from "../dist/core/theme.js";
import {accentFor} from "../dist/core/accent.js";

for (const preset of [
    "system",
    "dark",
    "light",
    "nord",
    "dracula",
    "gruvbox",
]) {
    const palette = presetPalette(preset, "dark", accentFor("blue"));
    assert.ok(
        contrastRatio(palette.text, palette.surface) >= 4.5,
        `${preset} text`,
    );
    assert.ok(
        contrastRatio(palette.textDim, palette.surface) >= 4.5,
        `${preset} dim`,
    );
}

const style = validateStyleOverrides({
    textScale: 99,
    radius: -1,
    opacity: 0,
    palette: "not-a-preset",
});
assert.deepEqual(style, {
    textScale: 3,
    radius: 0,
    opacity: 0.1,
    palette: null,
});
console.log("theme tests passed");

const themed = new Theme("light", undefined, "system", undefined, {
    radius: 27,
    opacity: 0.6,
});
assert.equal(
    themed.styleFor(),
    "background-color: rgba(255, 255, 255, 0.6); border-radius: 27px;",
);
assert.match(themed.styleFor({radius: 12}), /rgba\(255, 255, 255, 0.6\).*12px/);
assert.equal(new Theme("dark", undefined, "nord").palette.accent, "#88c0d0");
assert.equal(
    new Theme("dark", "red", "nord").palette.accent,
    accentFor("red").value,
);

for (const name of [
    "blue",
    "teal",
    "green",
    "yellow",
    "orange",
    "red",
    "pink",
    "purple",
    "slate",
    "brown",
]) {
    const palette = new Theme("light", name).palette;
    assert.ok(
        contrastRatio(palette.accentText, palette.accent) >= 4.5,
        name + " accent text",
    );
}
