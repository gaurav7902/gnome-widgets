import {mkdir, mkdtemp, readFile, readdir, rename, rm} from "node:fs/promises";
import {resolve} from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";

const execFileAsync = promisify(execFile);
const build = resolve("build");
await mkdir(build, {recursive: true});

const {uuid} = JSON.parse(await readFile("dist/metadata.json", "utf8"));
const filename = `${uuid}.shell-extension.zip`;
const staging = await mkdtemp(resolve(build, ".pack-"));
try {
    const extraSources = (await readdir("dist", {withFileTypes: true}))
        .filter(
            (entry) =>
                entry.isDirectory() &&
                !["schemas", "locales"].includes(entry.name),
        )
        .flatMap(({name}) => ["--extra-source", resolve("dist", name)]);
    const temporary = resolve(staging, filename);
    try {
        await execFileAsync("gnome-extensions", [
            "pack",
            "--out-dir",
            staging,
            "dist",
            ...extraSources,
        ]);
    } catch (error) {
        await rm(temporary, {force: true});
        console.warn(
            "gnome-extensions pack failed, falling back to zip:",
            error.message,
        );
        await execFileAsync("zip", ["-r", temporary, "."], {cwd: "dist"});
    }
    await rename(temporary, resolve(build, filename));
} finally {
    await rm(staging, {recursive: true, force: true});
}
