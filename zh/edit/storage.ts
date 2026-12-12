import { sha256 } from "@/utils/hash";
import type { App, MarkdownView, TFile } from "obsidian";

export interface Snapshot {
  readonly file: TFile;
  readonly path: string;
  readonly text: string;
}

const busy = new WeakSet<TFile>();

function assertCurrent(app: App, snapshot: Snapshot, current: string) {
  const { file, path, text } = snapshot;
  if (
    file.extension.toLowerCase() !== "md" ||
    file.path !== path ||
    app.vault.getAbstractFileByPath(path) !== file ||
    current !== text
  ) {
    throw new Error("笔记已更改、移动或删除，请重新打开笔记后再试。");
  }
  const normalized = text.replace(/\r\n/g, "\n");
  for (const { view } of app.workspace.getLeavesOfType("markdown")) {
    const pane = view as MarkdownView;
    if (
      pane.file === file &&
      pane.getMode() === "source" &&
      pane.editor.getValue().replace(/\r\n/g, "\n") !== normalized
    ) {
      throw new Error("笔记有未保存的改动，请等待保存后重试。");
    }
  }
}

export async function capture(app: App, file: TFile): Promise<Snapshot> {
  const snapshot = { file, path: file.path, text: await app.vault.read(file) };
  assertCurrent(app, snapshot, snapshot.text);
  return snapshot;
}

async function guarded<T>(file: TFile, work: () => Promise<T>): Promise<T> {
  if (busy.has(file)) throw new Error("正在修改这篇笔记，请稍后再试。");
  busy.add(file);
  try {
    return await work();
  } finally {
    busy.delete(file);
  }
}

function locations(app: App, path: string) {
  const dir = app.vault.configDir + "/copilot-edit-backups";
  return { dir, pointer: dir + "/" + sha256(path) + ".latest" };
}

async function replace(app: App, snapshot: Snapshot, next: string, valid?: () => boolean) {
  await app.vault.process(snapshot.file, (current) => {
    if (valid && !valid()) throw new Error("对话、笔记或授权已变化，已停止写入。");
    assertCurrent(app, snapshot, current);
    return next;
  });
}

export async function applyEdit(
  app: App,
  snapshot: Snapshot,
  next: string,
  valid?: () => boolean
): Promise<{ backup: string }> {
  return guarded(snapshot.file, async () => {
    const { path, text } = snapshot;
    if (!next.trim() || next === text) throw new Error("内容为空或未发生变化，已取消写入。");
    assertCurrent(app, snapshot, await app.vault.read(snapshot.file));
    const { adapter } = app.vault;
    const { dir, pointer } = locations(app, path);
    if (!(await adapter.exists(dir))) await adapter.mkdir(dir);
    const record = JSON.stringify({
      path,
      text,
      after: sha256(next),
      date: new Date().toISOString(),
    });
    const id = sha256(record);
    const backup = dir + "/" + id + ".json";
    await adapter.write(backup, record);
    if ((await adapter.read(backup)) !== record) throw new Error("原文备份校验失败，未修改笔记。");
    await replace(app, snapshot, next, valid);
    try {
      await adapter.write(pointer, id);
      if ((await adapter.read(pointer)) !== id) throw new Error();
    } catch {
      throw new Error("已更新笔记，但自动撤销不可用。原文备份位于 " + backup);
    }
    return { backup };
  });
}

export async function undoEdit(app: App, file: TFile): Promise<void> {
  await guarded(file, async () => {
    const snapshot = await capture(app, file);
    const { dir, pointer } = locations(app, snapshot.path);
    const { adapter } = app.vault;
    if (!(await adapter.exists(pointer))) throw new Error("这篇笔记没有可撤销的修改。");
    const id = await adapter.read(pointer);
    if (!/^[0-9a-f]{64}$/.test(id)) throw new Error("撤销记录损坏，未修改笔记。");
    const record = await adapter.read(dir + "/" + id + ".json");
    if (sha256(record) !== id) throw new Error("备份校验失败，未修改笔记。");
    const { path, text, after } = JSON.parse(record);
    if (path !== snapshot.path || typeof text !== "string" || sha256(snapshot.text) !== after) {
      throw new Error("笔记已被再次修改，无法安全撤销。");
    }
    await replace(app, snapshot, text);
    await adapter.remove(pointer);
  });
}
