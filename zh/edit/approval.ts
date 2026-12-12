import type { App } from "obsidian";

export const approvalKey = "copilot.zh.noteEditApproval.v1";
export const modes = {
  ask: { name: "请求批准", hint: "每次预览后点批准" },
  append: { name: "帮我批准", hint: "仅自动追加，改原文先问" },
  full: { name: "完全授权", hint: "自动写入当前笔记" },
};
export type ApprovalMode = keyof typeof modes;

export function readMode(app: App): ApprovalMode {
  try {
    const value = app.loadLocalStorage(approvalKey);
    return value === "full" || value === "append" ? value : "ask";
  } catch {
    return "ask";
  }
}

export function automatic(mode: ApprovalMode, before: string, after: string) {
  return (
    mode === "full" ||
    (mode === "append" && after.startsWith(before) && after.length > before.length)
  );
}
