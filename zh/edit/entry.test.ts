import type CopilotPlugin from "@/main";
import { fireEvent, screen } from "@testing-library/react";
import { registerNoteEditor, routeEdit, openNoteEditor } from "./entry";
import { generateEdit } from "./generate";
import { applyEdit, undoEdit } from "./storage";

jest.mock("./generate", () => ({ modelLabel: () => "测试模型", generateEdit: jest.fn() }));
jest.mock("./storage", () => ({
  capture: jest.fn(async () => ({ path: "计划.md", text: "原文" })),
  applyEdit: jest.fn(async () => ({ backup: "config/备份.json" })),
  undoEdit: jest.fn(),
}));
jest.mock("obsidian", () => ({
  Notice: jest.fn(),
  Modal: class {
    modalEl = document.createElement("div");
    titleEl = this.modalEl.appendChild(document.createElement("h2"));
    contentEl = this.modalEl.appendChild(document.createElement("div"));
    constructor(public app: unknown) {}
    open() {
      document.body.append(this.modalEl);
      this.onOpen();
    }
    close() {
      this.modalEl.remove();
      this.onClose();
    }
    onOpen() {}
    onClose() {}
  },
}));

describe("entry", () => {
  const file = { path: "计划.md", extension: "md" };
  const plugin = {
    app: { workspace: { getActiveFile: () => file } },
    addCommand: jest.fn(),
    register: jest.fn(),
  } as unknown as CopilotPlugin;
  beforeEach(() => {
    jest.clearAllMocks();
    registerNoteEditor(plugin);
    jest.mocked(generateEdit).mockResolvedValue("新稿 <img src=x>");
  });
  afterEach(() => {
    jest.mocked(plugin.register).mock.calls[0][0]();
    document.body.replaceChildren();
  });
  describe("routeEdit()", () => {
    it("leaves ordinary chat alone", () => {
      expect(routeEdit(plugin.app, "帮我解释一下 /改笔记", 0)).toBe(false);
      expect(routeEdit(plugin.app, "/改笔记本", 0)).toBe(false);
      expect(generateEdit).not.toHaveBeenCalled();
    });
    it("requires explicit generation, review and confirmation, then supports undo", async () => {
      expect(routeEdit(plugin.app, "/改笔记 请润色", 0)).toBe(true);
      expect(screen.getByDisplayValue("请润色")).toBeTruthy();
      expect(generateEdit).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText("生成预览"));
      await screen.findByText("新稿 <img src=x>");
      expect(document.querySelector("img")).toBeNull();
      expect(applyEdit).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText("确认写入"));
      await screen.findByText("改稿已保存");
      expect(applyEdit).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByText("撤销改稿"));
      expect(undoEdit).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText("恢复原文"));
      expect(undoEdit).toHaveBeenCalledWith(plugin.app, file);
    });
  });
  describe("openNoteEditor()", () => {
    it("cancels a pending request without writing", async () => {
      const started = new Promise<AbortSignal>((resolve) => {
        jest.mocked(generateEdit).mockImplementationOnce(async (_plugin, _text, _draft, signal) => {
          resolve(signal);
          return "新稿";
        });
      });
      openNoteEditor(plugin.app, "润色");
      fireEvent.click(screen.getByText("生成预览"));
      const signal = await started;
      fireEvent.click(screen.getByText("取消生成"));
      expect(signal.aborted).toBe(true);
      expect(applyEdit).not.toHaveBeenCalled();
    });
  });
});
