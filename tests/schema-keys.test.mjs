import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const gschemaPath = path.resolve(
    "schemas/org.gnome.shell.extensions.lumen.gschema.xml",
);
const xmlContent = fs.readFileSync(gschemaPath, "utf8");

const schemaKeys = new Map(
    [...xmlContent.matchAll(/<key\s+name="([^"]+)"\s+type="([^"]+)"/g)].map(
        ([, key, type]) => [key, type],
    ),
);
const types = {boolean: "b", string: "s", double: "d", int: "i", strv: "as"};
for (const file of fs.readdirSync("src", {recursive: true})) {
    if (!file.endsWith(".ts")) {
        continue;
    }
    const source = fs.readFileSync(path.join("src", file), "utf8");
    for (const [, methodType, key] of source.matchAll(
        /\.(?:get|set)_(boolean|string|double|int|strv)\(\s*"([^"]+)"/g,
    )) {
        assert.equal(schemaKeys.get(key), types[methodType], `${file}: ${key}`);
    }
    for (const [, key] of source.matchAll(
        /(?:\.bind\(\s*"|"changed::)([^"]+)"/g,
    )) {
        assert.ok(schemaKeys.has(key), `${file}: ${key}`);
    }
}

// Check keybinding name in keybinding.ts
const keybindingContent = fs.readFileSync(
    path.resolve("src/core/keybinding.ts"),
    "utf8",
);
// Look for default constructor arg or name usage
assert.equal(
    schemaKeys.get("toggle-edit-keybinding"),
    "as",
    "Schema must contain toggle-edit-keybinding",
);
assert.ok(
    keybindingContent.includes("toggle-edit-keybinding"),
    "keybinding.ts must reference toggle-edit-keybinding",
);

console.log("schema key test passed");
