import { type App, TFile } from "obsidian";
import { applyEdit, capture, undoEdit } from "./storage";

function fixture() {
  const file = Object.assign(new TFile(), { path: "目录/日记.md", extension: "md" });
  let saved = "原文";
  const editor = { getValue: () => saved };
  const disk = new Map<string, string>();
  const adapter = {
    exists: async (p: string) => disk.has(p),
    mkdir: async (p: string) => disk.set(p, ""),
    write: async (p: string, value: string) => {
      disk.set(p, value);
    },
    read: async (p: string) => disk.get(p) ?? "",
    remove: async (p: string) => disk.delete(p),
  };
  const vault = {
    adapter,
    configDir: ".config",
    read: async () => saved,
    getAbstractFileByPath: () => file,
    process: jest.fn(
      async (_file: TFile, change: (old: string) => string) => (saved = change(saved))
    ),
  };
  const workspace = {
    getLeavesOfType: () => [{ view: { file, editor, getMode: () => "source" } }],
  };
  const app = { vault, workspace } as unknown as App;
  return {
    app,
    file,
    adapter,
    vault,
    disk,
    editor,
    update: (s: string) => {
      saved = s;
    },
  };
}

describe("storage", () => {
  describe("capture()", () => {
    it("rejects unsaved editor changes", async () => {
      const { app, file, editor } = fixture();
      editor.getValue = () => "未保存";
      await expect(capture(app, file)).rejects.toThrow(/保存/);
    });
    it("permits a CRLF file displayed with LF", async () => {
      const { app, file, editor, update } = fixture();
      update("甲\r\n乙");
      editor.getValue = () => "甲\n乙";
      expect((await capture(app, file)).text).toBe("甲\r\n乙");
    });
  });
  describe("applyEdit()", () => {
    it("rechecks permission at the atomic write boundary", async () => {
      const { app, file, vault } = fixture();
      await expect(applyEdit(app, await capture(app, file), "改稿", () => false)).rejects.toThrow(
        "停止写入"
      );
      expect(await vault.read()).toBe("原文");
    });
    it("stores a verified, recoverable backup before changing a note", async () => {
      const { app, file, vault, adapter } = fixture();
      const { backup } = await applyEdit(app, await capture(app, file), "新版");
      expect(backup).toMatch(/^\.config\/copilot-edit-backups\//);
      expect(JSON.parse(await adapter.read(backup))).toMatchObject({
        path: file.path,
        text: "原文",
      });
      expect(await vault.read()).toBe("新版");
    });
    it.each(["", "  ", "原文"])("rejects empty and unchanged output %p", async (next) => {
      const { app, file, vault } = fixture();
      await expect(applyEdit(app, await capture(app, file), next)).rejects.toThrow();
      expect(vault.process).not.toHaveBeenCalled();
    });
    it("refuses a renamed file", async () => {
      const { app, file, vault } = fixture();
      const snapshot = await capture(app, file);
      file.path = "other.md";
      await expect(applyEdit(app, snapshot, "新版")).rejects.toThrow();
      expect(await vault.read()).toBe("原文");
    });
    it("leaves the note untouched after backup corruption", async () => {
      const { app, file, vault, adapter } = fixture();
      adapter.read = async () => "bad";
      await expect(applyEdit(app, await capture(app, file), "新版")).rejects.toThrow();
      expect(vault.process).not.toHaveBeenCalled();
    });
    it("checks the actual file in the atomic callback after backing up", async () => {
      const { app, file, vault, adapter, update } = fixture();
      const write = adapter.write;
      adapter.write = async (p, v) => {
        await write(p, v);
        update("并发修改");
      };
      await expect(applyEdit(app, await capture(app, file), "新版")).rejects.toThrow();
      expect(await vault.read()).toBe("并发修改");
    });
  });
  describe("undoEdit()", () => {
    it("restores the latest original once", async () => {
      const { app, file, vault } = fixture();
      await applyEdit(app, await capture(app, file), "新版");
      await applyEdit(app, await capture(app, file), "再次更新");
      await undoEdit(app, file);
      expect(await vault.read()).toBe("新版");
      await expect(undoEdit(app, file)).rejects.toThrow();
    });
    it("rejects subsequent manual changes", async () => {
      const { app, file, update, vault } = fixture();
      await applyEdit(app, await capture(app, file), "新版");
      update("后续修改");
      await expect(undoEdit(app, file)).rejects.toThrow();
      expect(await vault.read()).toBe("后续修改");
    });
    it("rejects a corrupted backup", async () => {
      const { app, file, disk, vault } = fixture();
      const { backup } = await applyEdit(app, await capture(app, file), "新版");
      disk.set(backup, disk.get(backup)!.replace("原文", "错字"));
      await expect(undoEdit(app, file)).rejects.toThrow();
      expect(await vault.read()).toBe("新版");
    });
  });
});
