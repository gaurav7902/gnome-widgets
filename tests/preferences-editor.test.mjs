import assert from "node:assert/strict";
import {defaults} from "../dist/lib/config.js";
import {PreferencesEditor} from "../dist/prefs/editor.js";

const config = defaults();
config.profiles.default.widgets = [
    {id: "one", type: "clock", config: {showSeconds: false}},
];
let current = JSON.stringify(config);
let writes = 0;
const editor = new PreferencesEditor({
    get_string: () => current,
    set_string: (_key, value) => {
        writes++;
        current = value;
        return true;
    },
});
editor.updateWidget("default", "one", (item) => ({
    ...item,
    config: {...item.config, showSeconds: true},
}));
editor.updateWidget("default", "one", (item) => ({...item, locked: true}));
const external = JSON.parse(current);
external.profiles.default.name = "Concurrent desktop change";
external.profiles.default.widgets[0].config.timeFormat = "24h";
current = JSON.stringify(external);
await new Promise((resolve) => setTimeout(resolve, 300));
assert.equal(writes, 1);
assert.equal(editor.config.profiles.default.name, "Concurrent desktop change");
assert.deepEqual(editor.config.profiles.default.widgets[0].config, {
    showSeconds: true,
    timeFormat: "24h",
});
assert.equal(editor.config.profiles.default.widgets[0].locked, true);
assert.equal(editor.import("{bad"), false);
assert.equal(editor.import("false"), false);
assert.equal(writes, 1);
const backup = editor.export();
assert.equal(editor.import(backup), true);
assert.equal(writes, 2);
assert.deepEqual(JSON.parse(editor.export()), JSON.parse(backup));
