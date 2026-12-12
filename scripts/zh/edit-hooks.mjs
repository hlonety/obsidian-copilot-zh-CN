function insert(source, anchor, value) {
  if (source.split(anchor).length !== 2) throw Error("Review Copilot edit integration: " + anchor);
  return source.replace(anchor, value);
}

export function connectEditor(file, source) {
  const path = file.replaceAll("\\", "/");
  if (path.endsWith("/apps/obsidian/src/main.ts")) {
    const register = "registerCommands(this, publishFile);";
    return (
      'import { registerNoteEditor } from "../../../zh/edit/entry";\n' +
      insert(source, register, register + "\n    registerNoteEditor(this);")
    );
  }
  if (path.endsWith("/apps/obsidian/src/components/Chat.tsx")) {
    const anchor = "if (!inputMessage && selectedImages.length === 0) return;";
    const handler = `
    if (routeEdit(app, inputMessage, selectedImages.length)) {
      if (!selectedImages.length) setInputMessage("");
      return;
    }
    const edit = chatEdit(app, chatUIState, inputMessage, includeActiveNote, [...contextNotes, ...(passedContextNotes || [])]);
    if (edit) {
      if (loading) return;
      if (selectedImages.length || selectedTextContexts.length || contextFolders?.length || contextTags?.length || webTabs?.length) {
        new Notice("整篇改稿只使用当前笔记，请先移除其他上下文和选区。");
        return;
      }
      const controller = new AbortController();
      setAbortController(controller);
      setInputMessage("");
      updateUserMessageHistory(inputMessage);
      safeSet.setLoading(true);
      try {
        await edit(controller.signal);
        if (!controller.signal.aborted && settings.autosaveChat) await handleSaveAsNote();
      } finally {
        if (abortControllerRef.current === controller) {
          safeSet.setLoading(false);
          setAbortController(null);
        }
      }
      return;
    }`;
    return (
      'import { routeEdit } from "../../../../zh/edit/entry";\n' +
      'import { chatEdit } from "../../../../zh/edit/conversation";\n' +
      insert(source, anchor, anchor + handler)
    );
  }
  return source;
}
