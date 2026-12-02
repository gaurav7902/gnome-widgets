import Gio from "gi://Gio";
import "./gio-async.js";

export interface AsyncFileReader {
    read(path: string): Promise<string>;
}

export class GioFileReader implements AsyncFileReader {
    async read(path: string): Promise<string> {
        const file = Gio.File.new_for_path(path);
        const [contents] = await file.load_contents_async(null);
        return new TextDecoder().decode(contents);
    }
}
