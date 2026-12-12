import type CopilotPlugin from "@/main";
import { generateEdit, modelLabel } from "./generate";

const mockInvoke = jest.fn<Promise<unknown>, [unknown, unknown]>();
const mockCreate = jest.fn();
const mockEntry = jest.fn<unknown, unknown[]>();
jest.mock("@/aiParams", () => ({ getModelKey: () => "model-id" }));
jest.mock("@/modelManagement", () => ({
  findChatBackendEntry: (...args: unknown[]) => mockEntry(...args),
  configuredModelToCustomModel: () => ({ name: "test" }),
}));
jest.mock("@/LLMProviders/chatModelManager", () => ({
  __esModule: true,
  default: { getInstance: () => ({ createModelInstanceFromBridged: mockCreate }) },
}));

const plugin = {
  modelManagement: {
    backendConfigRegistry: { resolveEnabled: () => [] },
    providerRegistry: { getApiKey: async () => "key" },
  },
} as unknown as CopilotPlugin;
const entry = {
  provider: { providerId: "p", displayName: "Service" },
  configuredModel: { info: { id: "test" } },
};
const signal = new AbortController().signal;
describe("generate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEntry.mockReturnValue(entry);
    mockCreate.mockResolvedValue({ invoke: mockInvoke });
  });
  describe("modelLabel()", () => {
    it("shows provider and model", () => expect(modelLabel(plugin)).toBe("Service · test"));
    it("reports missing model", () => {
      mockEntry.mockReturnValue(undefined);
      expect(modelLabel(plugin)).toBe("未配置快速聊天模型");
    });
  });
  describe("generateEdit()", () => {
    it("withholds YAML, preserves BOM and line endings, passes cancellation and no tools", async () => {
      const header = "\uFEFF---\r\nsecret: hidden\r\n---\r\n";
      mockInvoke.mockResolvedValue({ text: JSON.stringify({ markdown: "新\n内容" }) });
      const next = await generateEdit(plugin, header + "原文\r\n", "润色", signal);
      expect(next).toBe(header + "新\r\n内容\r\n");
      const [messages, config] = mockInvoke.mock.calls[0];
      expect(JSON.stringify(messages)).not.toContain("hidden");
      expect(JSON.stringify(messages)).toContain("润色");
      expect(config).toEqual({ signal });
    });
    it.each([
      { text: '{"markdown":"未完成"}', response_metadata: { finish_reason: "length" } },
      { text: '{"markdown":"禁止"}', additional_kwargs: { refusal: "refused" } },
      { text: '{"markdown":"  "}' },
      { text: '{"markdown":"truncated' },
      { text: '{"refused":true}' },
      { text: '{"markdown":"---\\na: 1\\n---\\nx"}' },
      { text: "Sorry, I cannot do this." },
    ])("rejects unsafe output %#", async (response) => {
      mockInvoke.mockResolvedValue(response);
      await expect(generateEdit(plugin, "原文", "润色", signal)).rejects.toThrow();
    });
    it("does not fall back to an unrelated model", async () => {
      mockEntry.mockReturnValue(undefined);
      await expect(generateEdit(plugin, "原文", "润色", signal)).rejects.toThrow("快速聊天");
      expect(mockEntry).toHaveBeenCalledWith([], "model-id", false);
      expect(mockCreate).not.toHaveBeenCalled();
    });
    it("does not send a cancelled request", async () => {
      const c = new AbortController();
      c.abort();
      await expect(generateEdit(plugin, "原文", "修改", c.signal)).rejects.toThrow();
      expect(mockInvoke).not.toHaveBeenCalled();
    });
  });
});
