import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {join} from "node:path";

for (const script of ["build", "pack"]) {
    execFileSync("npm", ["run", script], {stdio: "inherit"});
}

const {uuid} = JSON.parse(readFileSync("dist/metadata.json", "utf8"));
const zip = join("build", `${uuid}.shell-extension.zip`);
const listing = execFileSync("python3", ["scripts/list_zip.py", zip], {
    encoding: "utf8",
});
const included = new Set(listing.trim().split(/\r?\n/));
const required = readdirSync("dist", {recursive: true, withFileTypes: true})
    .filter((entry) => entry.isFile() && entry.name !== "gschemas.compiled")
    .map((entry) => join(entry.parentPath, entry.name).replace(/^dist\//, ""));
for (const file of required) {
    assert.ok(included.has(file), `Packed extension is missing ${file}`);
}
console.log(`Verified ${required.length} files in ${zip}`);
