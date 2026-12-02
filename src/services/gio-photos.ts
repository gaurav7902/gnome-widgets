import Gio from "gi://Gio";
import GLib from "gi://GLib";
import "./gio-async.js";
import type {PhotoEntry} from "../lib/photos.js";
import type {PhotoSource} from "./photos.js";

const imageTypes = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/tiff",
    "image/bmp",
    "image/heic",
    "image/heif",
    "image/avif",
]);

interface ScanOptions {
    maxDepth: number;
    maxFiles: number;
    isCancelled?: () => boolean;
}

export class GioPhotoSource implements PhotoSource {
    async enumerate(
        roots: readonly string[],
        options: ScanOptions,
    ): Promise<PhotoEntry[]> {
        const entries: PhotoEntry[] = [];
        let pathsRead = 0;
        let lastError: unknown;
        for (const root of roots) {
            if (options.isCancelled?.() || entries.length >= options.maxFiles) {
                break;
            }
            try {
                await this.walk(
                    Gio.File.new_for_path(root),
                    0,
                    options,
                    entries,
                );
                pathsRead++;
            } catch (error) {
                lastError = error;
            }
        }
        if (!pathsRead && lastError && !options.isCancelled?.()) {
            throw lastError;
        }
        return entries;
    }

    private async walk(
        directory: Gio.File,
        depth: number,
        options: ScanOptions,
        entries: PhotoEntry[],
    ): Promise<void> {
        const enumerator = await directory.enumerate_children_async(
            "standard::name,standard::display-name,standard::content-type,standard::type,time::modified",
            Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS,
            GLib.PRIORITY_DEFAULT,
            null,
        );
        try {
            while (
                !options.isCancelled?.() &&
                entries.length < options.maxFiles
            ) {
                const batch = await enumerator.next_files_async(
                    32,
                    GLib.PRIORITY_DEFAULT,
                    null,
                );
                if (!batch.length) {
                    break;
                }
                for (const info of batch) {
                    if (
                        options.isCancelled?.() ||
                        entries.length >= options.maxFiles
                    ) {
                        return;
                    }
                    const child = enumerator.get_child(info);
                    if (
                        info.get_file_type() === Gio.FileType.DIRECTORY &&
                        depth < options.maxDepth
                    ) {
                        try {
                            await this.walk(child, depth + 1, options, entries);
                        } catch {
                            // Other readable subdirectories still contribute results.
                        }
                    } else if (
                        info.get_file_type() === Gio.FileType.REGULAR &&
                        imageTypes.has(info.get_content_type() ?? "")
                    ) {
                        const path = child.get_path();
                        if (path !== null) {
                            entries.push({
                                path,
                                name: info.get_display_name(),
                                modifiedMs:
                                    Number(
                                        info.get_attribute_uint64(
                                            "time::modified",
                                        ),
                                    ) * 1000,
                            });
                        }
                    }
                }
            }
        } finally {
            await enumerator.close_async(GLib.PRIORITY_DEFAULT, null);
        }
    }
}
