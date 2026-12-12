import type CopilotPlugin from "@/main";
import { App, Modal, Notice, TFile } from "obsidian";
import { diffLines } from "diff";
import { generateEdit, modelLabel } from "./generate";
import { attachChatEditor } from "./conversation";
import { applyEdit, capture, undoEdit } from "./storage";

const editors = new WeakMap<App, (draft: string, undo: boolean) => void>();

export function registerNoteEditor(plugin: CopilotPlugin) {
  const app = plugin.app;
  let current: NoteEditor | undefined;
  editors.set(app, (draft, undo) => {
    if (current) {
      new Notice("请先完成或关闭当前改稿。");
      return;
    }
    const file = app.workspace.getActiveFile();
    if (!file || file.extension !== "md") {
      new Notice("请先打开一篇 Markdown 笔记。");
      return;
    }
    current = new NoteEditor(plugin, file, draft, undo, () => {
      current = undefined;
    });
    current.open();
  });
  plugin.register(() => {
    editors.delete(app);
    current?.close();
  });
  attachChatEditor(plugin);
  plugin.addCommand({
    id: "zh-edit-note",
    name: "改当前笔记",
    callback: () => openNoteEditor(app),
  });
  plugin.addCommand({
    id: "zh-undo-note",
    name: "撤销上次 AI 改稿",
    callback: () => editors.get(app)?.("", true),
  });
}

export function openNoteEditor(app: App, draft = "") {
  editors.get(app)?.(draft.replace(/^\s*\/改笔记(?:\s+|$)/u, ""), false);
}

export function routeEdit(app: App, draft: string, images: number) {
  if (!/^\/改笔记(?:\s|$)/u.test(draft.trimStart())) return false;
  if (images) new Notice("改稿仅使用文字，请先移除图片。");
  else openNoteEditor(app, draft);
  return true;
}

class NoteEditor extends Modal {
  private controller = new AbortController();
  private busy = false;

  constructor(
    private plugin: CopilotPlugin,
    private file: TFile,
    private draft: string,
    private undo: boolean,
    private release: () => void
  ) {
    super(plugin.app);
  }

  onOpen() {
    this.modalEl.classList.add("copilot-zh-editor");
    if (this.undo) this.confirmUndo();
    else this.compose();
  }

  onClose() {
    this.controller.abort();
    this.release();
  }

  private screen(title: string) {
    this.titleEl.textContent = title;
    this.contentEl.replaceChildren();
    this.contentEl.createDiv({ cls: "zh-path", text: this.file.path });
    this.contentEl.scrollTop = 0;
  }

  private button(parent: HTMLElement, text: string, action: () => void, primary = false) {
    const button = parent.createEl("button", { text, cls: primary ? "mod-cta" : "" });
    button.type = "button";
    button.onclick = action;
    return button;
  }

  private async run(task: () => Promise<void>) {
    if (this.busy || this.controller.signal.aborted) return;
    this.busy = true;
    this.contentEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      await task();
    } catch (err) {
      if (this.controller.signal.aborted) return;
      this.screen("操作未完成");
      this.contentEl.createEl("p", {
        text: err instanceof Error ? err.message : "操作失败，请检查模型和笔记状态。",
      });
      if (!this.undo) this.button(this.contentEl, "返回修改要求", () => this.compose());
      this.button(this.contentEl, "关闭", () => this.close());
    } finally {
      this.busy = false;
    }
  }

  private compose() {
    this.screen("改当前笔记");
    const path = this.file.path;
    const input = this.contentEl.createEl("textarea");
    input.rows = 4;
    input.placeholder = "例如：按主题整理成二级标题，保留原意和双链。";
    input.setAttribute("aria-label", "修改要求");
    input.value = this.draft;
    const model = modelLabel(this.plugin);
    this.contentEl.createEl("p", {
      cls: "zh-hint",
      text: "仅将本篇正文和要求发送给 " + model + "。不发送聊天历史或附件。确认前不会写入笔记。",
    });
    const row = this.contentEl.createDiv({ cls: "zh-actions" });
    this.button(row, "取消", () => this.close());
    const submit = this.button(
      row,
      "生成预览",
      () => {
        this.draft = input.value.trim();
        if (!this.draft) return;
        void this.run(async () => {
          this.screen("正在生成预览…");
          this.button(this.contentEl, "取消生成", () => this.close());
          const snapshot = await capture(this.app, this.file);
          const { signal } = this.controller;
          if (signal.aborted) return;
          if (snapshot.path !== path) throw Error("笔记位置已改变，请重新确认。");
          if (model !== modelLabel(this.plugin)) throw Error("模型已切换，请重新确认。");
          const next = await generateEdit(this.plugin, snapshot.text, this.draft, signal);
          if (signal.aborted) return;
          if (!next.trim() || next === snapshot.text) throw Error("没有可应用的改动。");
          this.screen("核对改动");
          const before = snapshot.text;
          const parts = diffLines(before, next, { maxEditLength: 1500, timeout: 150 });
          this.contentEl.createEl("p", {
            cls: "zh-hint",
            text:
              "原文 " +
              before.length +
              " 字符 → 新稿 " +
              next.length +
              " 字符。确认后会先备份，再替换整篇笔记。",
          });
          if (next.length < before.length / 2)
            this.contentEl.createEl("p", {
              cls: "zh-warning",
              text: "新稿少于原文的一半，请检查是否遗漏段落。",
            });
          const preview = this.contentEl.createDiv({ cls: "zh-diff" });
          if (parts) {
            for (const part of parts) {
              const el = preview.createDiv({
                cls: part.added ? "zh-add" : part.removed ? "zh-del" : "zh-same",
              });
              if (part.added || part.removed)
                el.createEl("strong", { text: part.added ? "＋ 新增" : "− 删除" });
              el.createDiv({ text: part.value });
            }
          } else {
            for (const [label, text] of [
              ["原文", before],
              ["新稿", next],
            ]) {
              preview.createEl("strong", { text: label });
              preview.createDiv({ text });
            }
          }
          const actions = this.contentEl.createDiv({ cls: "zh-actions" });
          this.button(actions, "返回修改", () => this.compose());
          this.button(
            actions,
            "确认写入",
            () =>
              void this.run(async () => {
                const { backup } = await applyEdit(this.app, snapshot, next);
                if (signal.aborted) return;
                this.screen("改稿已保存");
                this.contentEl.createEl("p", { cls: "zh-hint", text: "原文备份位置：" + backup });
                const done = this.contentEl.createDiv({ cls: "zh-actions" });
                this.button(done, "撤销改稿", () => this.confirmUndo());
                this.button(done, "完成", () => this.close(), true);
              }),
            true
          );
        });
      },
      true
    );
    input.oninput = () => {
      submit.disabled = !input.value.trim();
    };
    submit.disabled = !input.value.trim();
    input.focus();
  }

  private confirmUndo() {
    this.undo = true;
    this.screen("撤销上次 AI 改稿");
    this.contentEl.createEl("p", {
      text: "将恢复改稿前的内容。如果笔记之后有其他改动，恢复会停止。",
    });
    const row = this.contentEl.createDiv({ cls: "zh-actions" });
    this.button(row, "取消", () => this.close());
    this.button(
      row,
      "恢复原文",
      () =>
        void this.run(async () => {
          await undoEdit(this.app, this.file);
          if (!this.controller.signal.aborted) {
            new Notice("已恢复原文。");
            this.close();
          }
        }),
      true
    );
  }
}
