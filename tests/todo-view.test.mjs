import assert from "node:assert/strict";
import {appendTodoLine, toggleTodoLine} from "../dist/lib/todotxt.js";
import {parseTodo} from "../dist/lib/todotxt.js";
import {visibleTodos} from "../dist/lib/todo-view.js";

const items = parseTodo("(A) first\nx (B) done\nsecond");
const metadata = parseTodo("plan +work @home due:2025-04-01")[0];
assert.deepEqual(metadata.projects, ["work"]);
assert.deepEqual(metadata.contexts, ["home"]);
assert.equal(metadata.due, "2025-04-01");
assert.deepEqual(visibleTodos(items), [
    {text: "first", completed: false, priority: "(A)"},
    {text: "second", completed: false, priority: null},
]);
assert.equal(visibleTodos(items, true, 2).length, 2);
console.log("todo view tests passed");

const original = "(A) edit +project\r\n\r\nsecond @home";
const appended = appendTodoLine(original, "   New task\ncontinued ");
assert.equal(appended, original + "\r\nNew task continued\r\n");
const done = toggleTodoLine(appended, 2, "second @home");
assert.equal(
    done,
    "(A) edit +project\r\n\r\nx second @home\r\nNew task continued\r\n",
);
assert.equal(toggleTodoLine(done, 2, "x second @home"), appended);
assert.throws(
    () => toggleTodoLine(appended, 2, "stale row"),
    /changed on disk/,
);
