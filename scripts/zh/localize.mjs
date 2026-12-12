import ts from "typescript";
import { connectEditor } from "./edit-hooks.mjs";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const display =
  /^(aria-label|title|label|description|placeholder|tooltip|message|text|buttonText|confirmText|cancelText|emptyText|heading|subtitle|hint|helperText|loadingText|emptyMessage|ariaLabel|triggerLabel|searchPlaceholder|contentText|actionLabel|confirmButtonText|cancelButtonText|tooltipText)$/;
function target(node, file) {
  if (ts.isJsxText(node)) return true;
  let parent = node.parent;
  while (
    ts.isConditionalExpression(parent) ||
    ts.isParenthesizedExpression(parent) ||
    ts.isJsxExpression(parent)
  ) {
    if (parent.condition === node) return false;
    node = parent;
    parent = node.parent;
  }
  if (ts.isJsxElement(parent) || ts.isJsxFragment(parent)) return true;
  if (ts.isBindingElement(parent) || ts.isVariableDeclaration(parent)) {
    return /^(HOME_GREETING|DEFAULT_PLACEHOLDER|placeholder|tooltip|buttonText|ariaLabel|emptyMessage|confirmText|cancelText)$/.test(
      parent.name.getText()
    );
  }
  if (ts.isJsxAttribute(parent)) return display.test(parent.name.getText());
  if (ts.isPropertyAssignment(parent) && parent.initializer === node) {
    const key = parent.name.getText().replace(/['"]/g, "");
    const owner = parent.parent.parent;
    if (
      ts.isVariableDeclaration(owner) &&
      /^(COMMAND_NAMES|TAB_LABELS)$/.test(owner.name.getText())
    )
      return true;
    if (key === "name")
      return (
        /addCommand|registerCommand|createEl|createDiv|setting|modal/i.test(
          owner.getText().slice(0, 90)
        ) || /settings|commands|main\.ts/i.test(file)
      );
    if (
      /^(text|message|description)$/.test(key) &&
      !/\.tsx$|[\\/](settings|modals?|components)[\\/]/i.test(file)
    ) {
      return /^(createEl|createDiv|createSpan|createFragment)$/.test(
        owner.expression?.getText().split(".").pop()
      );
    }
    return display.test(key);
  }
  if (ts.isCallExpression(parent) || ts.isNewExpression(parent)) {
    const fn = parent.expression.getText().split(".").pop();
    const index = parent.arguments?.indexOf(node);
    if (fn === "addRibbonIcon" || fn === "setTooltip") return index === 1;
    if (fn === "setAttribute") return index === 1 && display.test(parent.arguments[0]?.text);
    return (
      index === 0 &&
      /^(Notice|setTitle|setName|setDesc|setText|setButtonText|setPlaceholder|setTooltip|setMessage|showNotice|setError|setStatusMessage|setWarning|setDescription|setLabel|setHeadingText|setContentText)$/.test(
        fn
      )
    );
  }
  return false;
}

export function transform(source, file, dict) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const edits = [],
    missing = new Set(),
    used = new Set();
  function visit(node) {
    const jsx = ts.isJsxText(node);
    const template = ts.isTemplateExpression(node);
    if ((jsx || template || ts.isStringLiteralLike(node)) && target(node, file)) {
      const raw = template
        ? node.head.text +
          node.templateSpans.map((s, i) => "${" + i + "}" + s.literal.text).join("")
        : node.text;
      const key = raw.trim().replace(/\s+/g, " ");
      const cn = dict.get(key);
      if (cn && cn !== key) {
        const start = jsx ? node.pos : node.getStart();
        const original = jsx
          ? JSON.stringify(
              key.replace(
                /&(amp|lt|gt|apos|quot);/g,
                (_, entity) => ({ amp: "&", lt: "<", gt: ">", apos: "'", quot: '"' })[entity]
              )
            )
          : source.slice(start, node.end);
        let translated = JSON.stringify(cn);
        if (template) {
          const parts = cn.split(/\$\{(\d+)\}/g);
          if (
            parts.length !== node.templateSpans.length * 2 + 1 ||
            parts.some((v, i) => i % 2 && Number(v) !== (i - 1) / 2)
          )
            throw Error("Placeholder mismatch: " + key);
          translated = parts
            .map((v, i) =>
              i % 2
                ? "(" + node.templateSpans[Number(v)].expression.getText() + ")"
                : JSON.stringify(v)
            )
            .join("+");
        }
        let value = "(__copilotZh?" + translated + ":" + original + ")";
        if (jsx) value = raw.match(/^\s*/)[0] + "{" + value + "}" + raw.match(/\s*$/)[0];
        else if (ts.isJsxAttribute(node.parent)) value = "{" + value + "}";
        edits.push([start, node.end, value]);
        used.add(key);
        return;
      }
      if (!cn && /[a-zA-Z]{2}/.test(key)) missing.add(key);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  for (const [start, end, value] of edits.reverse())
    source = source.slice(0, start) + value + source.slice(end);
  if (edits.length)
    source =
      'const __copilotZh = /^(zh|zh-cn|zh-hans|zh-sg)$/i.test(globalThis.localStorage?.getItem("language") || require("obsidian").moment?.locale?.() || "en");\n' +
      source;
  return { contents: source, missing, used, count: edits.length };
}

const dict = new Map();
for (const file of readdirSync("zh").filter((f) => f.endsWith(".json"))) {
  for (const [key, value] of Object.entries(JSON.parse(readFileSync("zh/" + file, "utf8")))) {
    if (typeof value !== "string" || !value.trim()) throw Error(key);
    dict.set(key, value);
  }
}
export default {
  name: "copilot-zh",
  setup(build) {
    const used = new Set(),
      missing = new Set();
    let count = 0;
    build.onLoad({ filter: /[\\/]apps[\\/]obsidian[\\/]src[\\/].*\.tsx?$/ }, ({ path }) => {
      if (/[/\\](prompts?|systemPrompts?|tools|__tests__)[/\\]/i.test(path)) return;
      const result = transform(readFileSync(path, "utf8"), path, dict);
      for (const key of result.used) used.add(key);
      for (const key of result.missing) missing.add(key);
      count += result.count;
      return {
        contents: connectEditor(path, result.contents.replaceAll("\r\n", "\n")),
        loader: path.endsWith(".tsx") ? "tsx" : "ts",
      };
    });
    build.onEnd((result) => {
      if (result.errors.length) return;
      if (count < 50) throw Error("Localization did not load");
      writeFileSync(
        "zh-report.json",
        JSON.stringify(
          {
            count,
            used: used.size,
            missing: [...missing].sort(),
            unused: [...dict.keys()].filter((k) => !used.has(k)),
          },
          null,
          2
        )
      );
    });
  },
};
