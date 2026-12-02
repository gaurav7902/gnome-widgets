import assert from "node:assert/strict";
import {readdir, readFile} from "node:fs/promises";

const styles = new URL("../styles/", import.meta.url);
const problems = [];
for (const file of await readdir(styles)) {
    if (!file.endsWith(".css")) {
        continue;
    }
    const raw = await readFile(new URL(file, styles), "utf8");
    const css = raw.replace(/\/\*[\s\S]*?\*\//g, "");
    const declarations = css.matchAll(
        /(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/gm,
    );
    for (const [, property, value] of declarations) {
        if (
            /^(?:gap|row-gap|column-gap|display|flex.*|grid.*|border-style|opacity)$/i.test(
                property,
            ) ||
            (/^border.*radius/i.test(property) && value.includes("%")) ||
            /\brgba?\([^)]*\//i.test(value)
        ) {
            problems.push(`${file}: ${property}: ${value.trim()}`);
        }
    }
}
assert.deepEqual(problems, [], "Unsupported St CSS");
