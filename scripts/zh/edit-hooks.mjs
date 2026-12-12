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
    const endInput = "onRemoveSelectedText={dismissSelection}\n        />";
    source = insert(
      source,
      "const handleSendMessage = async ({",
      "const handleSendMessage = async ({ approvalText,"
    );
    source = insert(
      source,
      "toolCalls?: string[];",
      "approvalText?: string; toolCalls?: string[];"
    );
    source = insert(
      source,
      endInput,
      endInput +
        `
        <ApprovalBar app={app} busy={loading} action={editAction(chatUIState,chatHistory.at(-1)?.id)}
          run={(approvalText)=>void handleSendMessage({approvalText})} />`
    );
    const handler = `
    if (!approvalText && routeEdit(app, inputMessage, selectedImages.length)) {
      if (!selectedImages.length) setInputMessage("");
      return;
    }
    const edit = chatEdit(app, chatUIState, approvalText ?? inputMessage, includeActiveNote, approvalText ? [] : [...contextNotes, ...(passedContextNotes || [])]);
    if (approvalText && !edit) return;
    if (edit) {
      if (loading) return;
      if (!approvalText && (selectedImages.length || selectedTextContexts.length || contextFolders?.length || contextTags?.length || webTabs?.length)) {
        new Notice("整篇改稿只使用当前笔记，请先移除其他上下文和选区。");
        return;
      }
      const controller = new AbortController();
      setAbortController(controller);
      if (!approvalText) {
        setInputMessage("");
        updateUserMessageHistory(inputMessage);
      }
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
      'import { chatEdit, editAction } from "../../../../zh/edit/conversation";\n' +
      'import { ApprovalBar } from "../../../../zh/edit/ApprovalBar";\n' +
      insert(
        source,
        anchor,
        "if (!approvalText && !inputMessage && selectedImages.length === 0) return;" + handler
      )
    );
  }
  return source;
}
