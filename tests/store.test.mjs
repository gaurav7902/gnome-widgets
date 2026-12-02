import assert from "node:assert/strict";
import {ConfigStore} from "../dist/core/store.js";

let json = "";
let writes = 0;
let reconciles = 0;
const changed = () => {
    if (store.reloadIfChanged()) {
        reconciles += 1;
    }
};
const store = new ConfigStore(
    {
        get_string: () => json,
        set_string: (_key, value) => {
            writes += 1;
            json = value;
            changed();
            return true;
        },
    },
    "profiles-json",
    0,
);
store.load();
store.save();
store.save();
await new Promise((resolve) => setTimeout(resolve, 10));

assert.equal(writes, 1);
assert.equal(reconciles, 0);
assert.ok(json);
const ownWrite = json;

const external = structuredClone(store.value);
external.profiles.default.name = "External update";
json = JSON.stringify(external);
changed();
assert.equal(reconciles, 1);
assert.equal(store.value.profiles.default.name, "External update");

json = ownWrite;
changed();
assert.equal(reconciles, 2);
assert.equal(store.value.profiles.default.name, "Default");

store.save();
json = JSON.stringify(external);
changed();
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(writes, 1);
assert.equal(reconciles, 3);

store.update((config) => {
    const updated = structuredClone(config);
    updated.profiles.default.name = "Saved before disable";
    return updated;
});
store.save();
store.save();
store.destroy();
store.destroy();

assert.equal(writes, 2);
assert.equal(reconciles, 3);
assert.equal(JSON.parse(json).profiles.default.name, "Saved before disable");
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(writes, 2);
