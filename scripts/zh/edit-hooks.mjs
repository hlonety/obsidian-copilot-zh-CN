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
    const routed = insert(
      source,
      anchor,
      anchor +
        '\n    if (routeEdit(app, inputMessage, selectedImages.length)) { if (!selectedImages.length) setInputMessage(""); return; }'
    );
    return (
      'import { openNoteEditor, routeEdit } from "../../../../zh/edit/entry";\n' +
      insert(
        routed,
        "<ChatInput\n",
        '<button type="button" className="copilot-zh-trigger" disabled={loading} onClick={() => openNoteEditor(app, inputMessage)}>改当前笔记</button>\n<ChatInput\n'
      )
    );
  }
  return source;
}
