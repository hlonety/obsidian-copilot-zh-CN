import { test } from "node:test";
import assert from "node:assert/strict";
import { transform } from "./localize.mjs";
import { transformSync } from "esbuild";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { connectEditor } from "./edit-hooks.mjs";

test("register edit commands and intercept the shortcut before normal chat", () => {
  for (const file of ["main.ts", "components/Chat.tsx"]) {
    const path = "/apps/obsidian/src/" + file;
    const source = readFileSync("." + path, "utf8").replaceAll("\r\n", "\n");
    const result = connectEditor(path, source);
    if (file === "main.ts") assert.match(result, /registerNoteEditor\(this\)/);
    else {
      assert.doesNotMatch(result, /copilot-zh-trigger/);
      assert.ok(result.indexOf("<ApprovalBar ") > result.indexOf("<ChatInput"));
      assert.match(result, /if \(!approvalText\) \{\s+setInputMessage/);
      transformSync(result, { loader: "tsx" });
      assert.match(result, /await edit\(controller.signal\)/);
      assert.ok(result.indexOf("chatEdit(app,") < result.indexOf("chatUIState.sendMessage("));
      assert.ok(
        result.indexOf("routeEdit(app,") > 0 &&
          result.indexOf("routeEdit(app,") < result.indexOf("chatUIState.sendMessage(")
      );
    }
    assert.throws(() => connectEditor(path, ""), /Review Copilot/);
  }
});
test("use Chinese only in Simplified Chinese and preserve command IDs", () => {
  const input = 'const COMMAND_NAMES = {save:"Save"}; [COMMAND_NAMES.save,"Save"]';
  const { contents } = transform(input, "constants.ts", dict);
  for (const [locale, expected] of [
    ["zh", "保存"],
    ["zh-CN", "保存"],
    ["zh-TW", "Save"],
    ["en", "Save"],
  ]) {
    const result = runInNewContext(contents, { localStorage: { getItem: () => locale } });
    assert.deepEqual([...result], [expected, "Save"]);
  }
});
const dict = new Map([
  ["Save", "保存"],
  ["Open ${0}", "打开 ${0}"],
]);
test("translate display strings only", () => {
  const input =
    'const key="Save"; const obj={value:"Save",label:"Save"}; const view=<button aria-label="Save">Save</button>; new Notice(`Open ${file}`)';
  const { contents } = transform(input, "widget.tsx", dict);
  assert.match(contents, /key="Save"/);
  assert.match(contents, /value:"Save"/);
  assert.equal(contents.split("保存").length, 4);
  assert.match(contents, /打开 /);
  transformSync(contents, { loader: "tsx" });
});
test("untranslated messages retain their text", () => {
  const input = "const view=<button>Other</button>";
  assert.equal(transform(input, "widget.tsx", dict).contents, input);
});
