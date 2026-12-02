import assert from "node:assert";
import {resetSessionState} from "../dist/core/session.js";

const fakeSettings = {
    editMode: true,
    set_boolean(key, value) {
        assert.strictEqual(key, "edit-mode");
        this.editMode = value;
        return true;
    },
};

resetSessionState(fakeSettings);
assert.strictEqual(fakeSettings.editMode, false);
assert.throws(
    () => resetSessionState({set_boolean: () => false}),
    /clear edit mode/,
);
console.log("session.test.mjs passed");
