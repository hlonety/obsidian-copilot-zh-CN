import type { ChatMessage } from "@/types/message";
import { TFile } from "obsidian";
import type CopilotPlugin from "@/main";
import { MessageRepository } from "@/core/MessageRepository";
import { attachChatEditor, chatEdit } from "./conversation";

jest.mock("@/logger", () => ({ logInfo: jest.fn() }));
jest.mock("@/utils", () => ({
  formatDateTime: () => ({ epoch: 1, fileName: "test", display: "test" }),
}));
jest.mock("@/aiParams", () => ({ getModelKey: () => "local" }));
jest.mock("@/modelManagement", () => ({
  findChatBackendEntry: () => ({
    provider: { providerId: "local" },
    configuredModel: { info: { id: "test" } },
  }),
  configuredModelToCustomModel: () => ({ name: "local" }),
}));
const mockInvoke = jest.fn();
jest.mock("@/LLMProviders/chatModelManager", () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      createModelInstanceFromBridged: async () => ({
        invoke: mockInvoke,
      }),
    }),
  },
}));

describe("chatFlow", () => {
  it.each([
    [
      "把拼音的字体放大些，太小了",
      "",
      "<ruby>对<rt>duì</rt></ruby>",
      '<ruby>对<rt style="font-size:0.8em">duì</rt></ruby>',
    ],
    [
      "就用方法二",
      "",
      "<ruby>对<rt>duì</rt></ruby>",
      '<ruby>对<rt style="font-size:0.8em">duì</rt></ruby>',
    ],
    [
      "你直接帮我执行呀",
      "",
      "<ruby>对<rt>duì</rt></ruby>",
      '<ruby>对<rt style="font-size:0.8em">duì</rt></ruby>',
    ],
    [
      "我是需要你直接在文章里面修改，不是发给我让我自己去改",
      "",
      "<ruby>对<rt>duì</rt></ruby>",
      '<ruby>对<rt style="font-size:0.8em">duì</rt></ruby>',
    ],
    ["把周一改成周三", "---\nstatus: draft\n---\n", "周一开会\n", "周三开会"],
    ["你能向文档中写入对酒当歌人生几何的诗句吗", "", "", "对酒当歌，人生几何！"],
    ["请在这篇笔记里写一首诗", "---\nstatus: draft\n---\n", "", "对酒当歌，人生几何！"],
  ])("previews, saves and undoes %s", async (request, header, body, answer) => {
    const ruby = body.includes("<ruby>");
    mockInvoke.mockReset().mockResolvedValue({ text: JSON.stringify({ markdown: answer }) });
    const file = Object.assign(new TFile(), { path: "周记.md", extension: "md" });
    const original = header + body;
    let contents = original;
    const disk = new Map<string, string>();
    const plugin = {
      register: jest.fn(),
      app: {
        loadLocalStorage: () => (ruby ? "full" : "ask"),
        workspace: { getActiveFile: () => file, getLeavesOfType: () => [] },
        vault: {
          configDir: "config",
          getAbstractFileByPath: () => file,
          read: async () => contents,
          process: async (_file: TFile, fn: (current: string) => string) => {
            contents = fn(contents);
          },
          adapter: {
            exists: async (p: string) => disk.has(p),
            mkdir: async () => {},
            write: async (p: string, data: string) => disk.set(p, data),
            read: async (p: string) => disk.get(p),
            remove: async (p: string) => disk.delete(p),
          },
        },
      },
      modelManagement: {
        backendConfigRegistry: { resolveEnabled: () => [] },
        providerRegistry: { getApiKey: async () => "" },
      },
    } as unknown as CopilotPlugin;
    const repo = new MessageRepository();
    const chat = {
      getMessages: () => repo.getDisplayMessages(),
      addMessage: (message: ChatMessage) => repo.addMessage(message),
    };
    attachChatEditor(plugin);
    if (ruby) {
      const turns = [
        [
          "把拼音的字体放大些，太小了",
          '方法一：使用全局 CSS。方法二：内联样式 <rt style="font-size:0.8em">',
        ],
        ["就用方法二", "请使用查找和替换。"],
        ["你直接帮我执行呀", "请把生成的内容粘贴到笔记中。"],
      ];
      for (const [question, answerText] of turns) {
        if (question === request) break;
        chat.addMessage({ message: question, sender: "user", timestamp: null, isVisible: true });
        chat.addMessage({ message: answerText, sender: "ai", timestamp: null, isVisible: true });
      }
    }
    const send = async (text: string) => {
      const run = chatEdit(plugin.app, chat, text, true, []);
      if (!run) throw Error("not routed: " + text);
      await run(new AbortController().signal);
      return chat.getMessages().at(-1)?.message;
    };
    if (ruby) {
      expect(await send(request)).toContain("已自动写入");
      expect(mockInvoke).not.toHaveBeenCalled();
      expect(contents).toBe(answer);
      await send("撤销改稿");
      expect(contents).toBe(original);
      return;
    }
    expect(await send(request)).toContain("+ " + answer);
    expect(contents).toBe(original);
    expect(await send("确认写入")).toContain("已备份");
    expect(contents).toBe(header + answer + (body.endsWith("\n") ? "\n" : ""));
    expect(await send("撤销改稿")).toContain("已恢复");
    expect(contents).toBe(original);
    expect(disk.size).toBe(1);
    expect(chat.getMessages().map((m) => m.sender)).toEqual([
      "user",
      "ai",
      "user",
      "ai",
      "user",
      "ai",
    ]);
  });
});
