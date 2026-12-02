import {execFileSync} from "node:child_process";
import {copyFile, cp, mkdir, readFile, rm} from "node:fs/promises";

const root = new URL("../", import.meta.url);
execFileSync("npm", ["run", "verify-pack"], {cwd: root, stdio: "inherit"});

const output = new URL("build/site/", root);
const downloads = new URL("downloads/", output);
const {uuid} = JSON.parse(
    await readFile(new URL("metadata.json", root), "utf8"),
);
const archive = `${uuid}.shell-extension.zip`;

await rm(output, {recursive: true, force: true});
await cp(new URL("website/", root), output, {recursive: true});
await mkdir(downloads, {recursive: true});
await copyFile(new URL(`build/${archive}`, root), new URL(archive, downloads));

console.log("GitHub Pages site built in build/site/");
