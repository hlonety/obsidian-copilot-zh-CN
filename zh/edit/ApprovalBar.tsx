import type { App } from "obsidian";
import React, { useState } from "react";
import { approvalKey, readMode, modes } from "./approval";

interface Props {
  app: App;
  busy: boolean;
  action: "review" | "undo" | undefined;
  run: (text: string) => void;
}

export function ApprovalBar({ app, busy, action, run }: Props) {
  const [, refresh] = useState(0);
  const [failed, setFailed] = useState(false);
  const mode = readMode(app);
  return (
    <div className="copilot-zh-approval" data-mode={mode}>
      <div className="zh-mode-row">
        <select
          aria-label="当前笔记改稿权限"
          value={mode}
          disabled={busy}
          onChange={(event) => {
            const chosen = event.currentTarget.value;
            try {
              app.saveLocalStorage(approvalKey, chosen);
              setFailed(readMode(app) !== chosen);
            } catch {
              setFailed(true);
            }
            refresh((n) => n + 1);
          }}
        >
          {Object.entries(modes).map(([key, value]) => (
            <option key={key} value={key}>
              {value.name}
            </option>
          ))}
        </select>
        <span role="status">
          {failed
            ? "权限未保存，请重试"
            : action === "review"
              ? "本次待批准，切换从下次生效"
              : modes[mode].hint}
        </span>
        {action === "undo" && (
          <button type="button" disabled={busy} onClick={() => run("撤销改稿")}>
            撤销
          </button>
        )}
      </div>
      {action === "review" && (
        <div className="zh-review-row">
          <button type="button" disabled={busy} onClick={() => run("取消修改")}>
            放弃
          </button>
          <button type="button" className="mod-cta" disabled={busy} onClick={() => run("确认写入")}>
            批准写入
          </button>
        </div>
      )}
    </div>
  );
}
