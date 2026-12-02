import Gio from "gi://Gio";
import GLib from "gi://GLib";
import "./gio-async.js";
import type {FileContentReader, FileMonitor} from "./file-content.js";

export class GioFileContentReader implements FileContentReader {
    async read(path: string): Promise<string> {
        const file = Gio.File.new_for_path(path);
        const [contents] = await file.load_contents_async(null);
        return new TextDecoder().decode(contents);
    }

    async updateAtomic(
        path: string,
        edit: (contents: string) => string,
        cancellable: Gio.Cancellable,
    ): Promise<string> {
        const file = Gio.File.new_for_path(path);
        let contents = "";
        let etag: string | null = null;
        try {
            const [bytes, currentTag] =
                await file.load_contents_async(cancellable);
            contents = new TextDecoder().decode(bytes);
            etag = currentTag;
        } catch (error) {
            if (!hasIOError(error, Gio.IOErrorEnum.NOT_FOUND)) {
                throw error;
            }
        }
        const updated = edit(contents);
        if (updated !== contents) {
            await this.writeAtomic(path, updated, etag, cancellable);
        }
        return updated;
    }

    async writeAtomic(
        path: string,
        contents: string,
        etag: string | null = null,
        cancellable: Gio.Cancellable | null = null,
    ): Promise<void> {
        const file = Gio.File.new_for_path(path);
        const bytes = new GLib.Bytes(new TextEncoder().encode(contents));
        try {
            await replaceContents(file, bytes, etag, cancellable);
        } catch (error) {
            const parent = file.get_parent();
            if (!parent || !hasIOError(error, Gio.IOErrorEnum.NOT_FOUND)) {
                throw error;
            }
            await makeParents(parent, cancellable);
            await replaceContents(file, bytes, etag, cancellable);
        }
    }
}

export const hasIOError = (error: unknown, code: number): boolean =>
    error instanceof GLib.Error && error.matches(Gio.io_error_quark(), code);

async function makeParents(
    directory: Gio.File,
    cancellable: Gio.Cancellable | null,
): Promise<void> {
    try {
        await directory.make_directory_async(
            GLib.PRIORITY_DEFAULT,
            cancellable,
        );
    } catch (error) {
        if (hasIOError(error, Gio.IOErrorEnum.EXISTS)) {
            return;
        }
        const parent = directory.get_parent();
        if (!parent || !hasIOError(error, Gio.IOErrorEnum.NOT_FOUND)) {
            throw error;
        }
        await makeParents(parent, cancellable);
        await makeParents(directory, cancellable);
    }
}

function replaceContents(
    file: Gio.File,
    bytes: GLib.Bytes,
    etag: string | null,
    cancellable: Gio.Cancellable | null,
): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        file.replace_contents_bytes_async(
            bytes,
            etag,
            false,
            Gio.FileCreateFlags.NONE,
            cancellable,
            (_source, result) => {
                try {
                    file.replace_contents_finish(result);
                    resolve();
                } catch (error) {
                    reject(error);
                }
            },
        );
    });
}

interface PathLikeFile {
    get_path(): string;
}

export class GioFileMonitor implements FileMonitor {
    watch(path: string, callback: () => void): {cancel(): void} {
        const file = Gio.File.new_for_path(path);
        const targetPath = file.get_path();
        const parent = file.get_parent();
        // Watch the containing directory rather than the file itself. Atomic
        // writes replace the target inode, which can silently detach a file
        // monitor; the directory monitor continues to see that replacement.
        const monitor = parent
            ? parent.monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null)
            : file.monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
        let source: number | null = null;
        const signal = monitor.connect(
            "changed",
            (
                _monitor: unknown,
                changedFile: PathLikeFile | null,
                otherFile: PathLikeFile | null,
            ) => {
                const matchesTarget = [changedFile, otherFile].some(
                    (changed) => changed?.get_path() === targetPath,
                );
                if (!matchesTarget) {
                    return;
                }
                if (source !== null) {
                    GLib.Source.remove(source);
                }
                source = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
                    source = null;
                    callback();
                    return GLib.SOURCE_REMOVE;
                });
            },
        );
        return {
            cancel: () => {
                if (source !== null) {
                    GLib.Source.remove(source);
                    source = null;
                }
                monitor.disconnect(signal);
                monitor.cancel();
            },
        };
    }
}

export function resolveWidgetFile(
    type: string,
    config: Record<string, unknown>,
): string | null {
    const {path, source} = config;
    if (type === "text" && source === "inline") {
        return null;
    }
    if (typeof path === "string" && path.trim()) {
        return path.trim();
    }
    return type === "todo"
        ? GLib.build_filenamev([GLib.get_home_dir(), "todo.txt"])
        : null;
}
