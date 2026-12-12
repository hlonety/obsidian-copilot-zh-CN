/* eslint-disable obsidianmd/no-nodejs-modules -- Node-only build tooling */
import { test } from "node:test";
import assert from "node:assert/strict";
import { transform } from "./localize.mjs";
import { transformSync } from "esbuild";
import { runInNewContext } from "node:vm";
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
