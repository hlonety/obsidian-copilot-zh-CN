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
jest.mock("@/LLMProviders/chatModelManager", () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      createModelInstanceFromBridged: async () => ({
        invoke: async () => ({ text: JSON.stringify({ markdown: "周三开会" }) }),
      }),
    }),
  },
}));

describe("chatFlow", () => {
  it("routes chat through a simulated model and restores exact original text using a verified backup", async () => {
    const file = Object.assign(new TFile(), { path: "周记.md", extension: "md" });
    const header = "---\nstatus: draft\n---\n";
    const original = header + "周一开会\n";
    let contents = original;
    const disk = new Map<string, string>();
    const plugin = {
      register: jest.fn(),
      app: {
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
    const send = async (text: string) => {
      const run = chatEdit(plugin.app, chat, text, true, []);
      if (!run) throw Error("not routed: " + text);
      await run(new AbortController().signal);
      return chat.getMessages().at(-1)?.message;
    };
    expect(await send("把周一改成周三")).toContain("+ 周三开会");
    expect(contents).toBe(original);
    expect(await send("确认写入")).toContain("已备份");
    expect(contents).toBe(header + "周三开会\n");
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
