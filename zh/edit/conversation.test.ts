import type CopilotPlugin from "@/main";
import type { ChatMessage } from "@/types/message";
import { TFile } from "obsidian";
import { attachChatEditor, chatEdit, isEditRequest, editAction } from "./conversation";
import { generateEdit } from "./generate";
import { applyEdit, undoEdit, capture } from "./storage";

jest.mock("./generate", () => ({ generateEdit: jest.fn() }));
jest.mock("./storage", () => ({ applyEdit: jest.fn(), capture: jest.fn(), undoEdit: jest.fn() }));

describe("conversation", () => {
  describe("isEditRequest()", () => {
    it.each([
      "把拼音的字体放大些，太小了",
      "请把注音字号调到0.9em",
      "把标题的字调小一点",
      "拼音再大一点",
      "帮我把当前笔记整理成表格",
      "你能向文档中写入对酒当歌人生几何的诗句吗",
      "能不能在文档里写上今天的计划？",
      "可以帮我把上面的诗写到笔记里吗？",
      "你能把这首诗加到当前笔记吗？",
      "向文档中写入一句话",
      "帮我在笔记里写个开头",
      "把第二段改成列表",
      "请在文末加一个总结",
      "帮我重新排版，重点加粗",
      "帮我把这篇笔记润色一下",
      "把上面这段写入当前笔记",
      "修改当前文档的标题",
      "在当前笔记里加一句早上好",
      "可以帮我修改一下当前笔记吗？",
      "请把当前笔记的错别字改一下",
      "帮我改一下",
      "把周一改成周三",
      "帮我在最后加一段总结",
      "把刚才的回答加到笔记里",
      "直接帮我改这篇笔记",
      "把这些内容写到当前文档",
      "改当前笔记，把明天改成周五",
    ])("handles %s", (text) => expect(isEditRequest(text, true, false)).toBe(true));
    it.each([
      "拼音字体怎么放大？",
      "把拼音的字体放大些可以吗？只告诉我方法",
      "不要放大拼音字号",
      "把手机系统字体放大些",
      "怎样才能改当前笔记？",
      "怎么修改当前笔记",
      "不要修改当前笔记，只给建议",
      "当前笔记有什么优化建议？",
      "帮我总结当前笔记",
      "帮我写一篇关于整理笔记的文章",
      "整理一下下面这段文字：苹果",
      "帮我解释改写技巧",
      "/改笔记 润色",
      "这篇笔记是你修改的吗？",
      "请删除当前笔记",
      "帮我修改所有笔记",
      "帮我润色：一段临时文字",
      "当前笔记中有什么待办？",
      "请问当前笔记该如何润色",
      "帮我修改下面的代码：const x = 3",
      "你可以直接修改当前笔记吗",
      "你能向文档中写入内容吗？",
      "你能写入笔记吗",
      "你能告诉我怎么向文档中写入文字吗",
      "你能向文档中写入吗？",
      "不要向文档写入任何文字",
    ])("leaves %s to chat", (text) => expect(isEditRequest(text, true, false)).toBe(false));
  });
  describe("chatEdit()", () => {
    const file = Object.assign(new TFile(), { path: "工作.md", extension: "md" });
    let active = file;
    const plugin = {
      app: { workspace: { getActiveFile: () => active }, loadLocalStorage: jest.fn() },
      register: jest.fn(),
    } as unknown as CopilotPlugin;
    let messages: ChatMessage[] = [];
    const chat = {
      getMessages: () => messages,
      addMessage: (m: ChatMessage) => messages.push({ ...m, id: String(messages.length + 1) }),
    };
    const send = async (text: string, enabled = true) => {
      const edit = chatEdit(plugin.app, chat, text, enabled, []);
      expect(edit).toBeDefined();
      await edit?.(new AbortController().signal);
      return messages.at(-1)?.message;
    };
    beforeEach(() => {
      jest.resetAllMocks();
      active = file;
      messages = [];
      attachChatEditor(plugin);
      jest.mocked(capture).mockResolvedValue({ file, path: file.path, text: "原文" });
      jest.mocked(generateEdit).mockResolvedValue("新稿");
    });
    it("supports typed instructions, refinement, confirmation, and undo", async () => {
      expect(await send("帮我润色当前笔记")).toContain("+ 新稿");
      expect(applyEdit).not.toHaveBeenCalled();
      jest.mocked(generateEdit).mockResolvedValue("短稿");
      await send("再精简一点");
      expect(generateEdit).toHaveBeenLastCalledWith(
        plugin,
        "新稿",
        "再精简一点",
        expect.anything()
      );
      expect(await send("确认写入")).toContain("已备份");
      expect(applyEdit).toHaveBeenCalledWith(
        plugin.app,
        expect.objectContaining({ text: "原文" }),
        "短稿",
        expect.any(Function)
      );
      await send("撤销改稿");
      expect(undoEdit).toHaveBeenCalledWith(plugin.app, file);
    });
    it("does not submit unattached content", async () => {
      await send("改当前笔记", false);
      expect(capture).not.toHaveBeenCalled();
    });
    it("resolves a numbered choice and a short follow-up from a note edit", async () => {
      const say = (sender: string, message: string) =>
        chat.addMessage({ sender, message, timestamp: null, isVisible: true });
      say("user", "帮我把当前笔记整理成表格");
      say("ai", "方法一：按日期分组。方法二：按负责人分组。");
      say("user", "就用方法二");
      say("ai", "请手工替换。");
      await send("你直接帮我执行呀");
      const instruction = jest.mocked(generateEdit).mock.calls[0][2];
      expect(instruction).toContain("按负责人分组");
      expect(instruction).toContain("就用方法二");
    });
    it("does not execute an unrelated proposal", () => {
      chat.addMessage({
        sender: "user",
        message: "哪家餐厅好？",
        timestamp: null,
        isVisible: true,
      });
      chat.addMessage({
        sender: "ai",
        message: "方法一：在家吃。方法二：出门。",
        timestamp: null,
        isVisible: true,
      });
      expect(chatEdit(plugin.app, chat, "就用方法二", true, [])).toBeUndefined();
      expect(generateEdit).not.toHaveBeenCalled();
    });
    it("asks for the missing edit rather than acting on a different note", async () => {
      const other = Object.assign(new TFile(), { path: "旧稿.md" });
      chat.addMessage({
        message: "把拼音字体放大",
        sender: "user",
        timestamp: null,
        isVisible: true,
        context: { notes: [other], urls: [] },
      });
      chat.addMessage({
        message: "方法二：内联样式",
        sender: "ai",
        timestamp: null,
        isVisible: true,
      });
      expect(await send("请直接帮我执行")).toContain("没找到");
      expect(generateEdit).not.toHaveBeenCalled();
      expect(applyEdit).not.toHaveBeenCalled();
    });
    it.each([
      ["full", "新稿", true],
      ["append", "原文追加", true],
      ["append", "重写", false],
      ["ask", "原文追加", false],
    ] as const)("handles %s with %s", async (mode, next, write) => {
      jest.mocked(plugin.app.loadLocalStorage).mockReturnValue(mode);
      jest.mocked(generateEdit).mockResolvedValue(next);
      await send("帮我润色当前笔记");
      expect(applyEdit).toHaveBeenCalledTimes(write ? 1 : 0);
      expect(editAction(chat, messages.at(-1)?.id)).toBe(write ? "undo" : "review");
      expect(editAction(chat, "different")).toBeUndefined();
    });
    it("stops automatic writing when the user switches notes mid-generation", async () => {
      jest.mocked(plugin.app.loadLocalStorage).mockReturnValue("full");
      jest.mocked(generateEdit).mockImplementationOnce(async () => {
        active = Object.assign(new TFile(), { path: "其他.md", extension: "md" });
        return "新稿";
      });
      await send("帮我润色当前笔记");
      expect(applyEdit).not.toHaveBeenCalled();
    });
    it("cannot confirm a cancelled draft", async () => {
      await send("帮我润色当前笔记");
      await send("取消修改");
      await send("确认写入");
      expect(applyEdit).not.toHaveBeenCalled();
    });
    it("blocks writes after switching notes", async () => {
      await send("把当前笔记整理成表格");
      active = Object.assign(new TFile(), { path: "其他.md", extension: "md" });
      await send("确认写入");
      expect(applyEdit).not.toHaveBeenCalled();
    });
    it("blocks stale confirmations from another conversation", async () => {
      await send("帮我修改当前笔记");
      messages = [];
      await send("确认写入");
      expect(applyEdit).not.toHaveBeenCalled();
    });
    it("quotes the previous reply only on request", async () => {
      chat.addMessage({ message: "示例材料", sender: "ai", timestamp: null, isVisible: true });
      await send("把上面的内容写入当前笔记");
      expect(generateEdit).toHaveBeenCalledWith(
        plugin,
        "原文",
        expect.stringContaining("示例材料"),
        expect.anything()
      );
    });
    it("discards aborted responses", async () => {
      const controller = new AbortController();
      jest.mocked(generateEdit).mockImplementation(async () => {
        controller.abort();
        return "晚到的回复";
      });
      await chatEdit(plugin.app, chat, "重写这篇笔记", true, [])?.(controller.signal);
      expect(messages).toHaveLength(1);
      await send("确认写入");
      expect(applyEdit).not.toHaveBeenCalled();
    });
  });
});
