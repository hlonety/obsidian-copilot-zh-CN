import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import { ApprovalBar } from "./ApprovalBar";
import { readMode, automatic } from "./approval";

describe("ApprovalBar", () => {
  const fixture = () => {
    let value: unknown;
    const app = {
      loadLocalStorage: () => value,
      saveLocalStorage: (_key: string, newValue: unknown) => {
        value = newValue;
      },
    } as unknown as App;
    const run = jest.fn();
    return { app, run, busy: false };
  };
  it("defaults to approval and remembers the selected mode across mounts", () => {
    const props = fixture();
    const { unmount } = render(React.createElement(ApprovalBar, { ...props, action: undefined }));
    expect(screen.getByDisplayValue("请求批准")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "append" } });
    expect(readMode(props.app)).toBe("append");
    unmount();
    render(React.createElement(ApprovalBar, { ...props, action: "review" }));
    expect(screen.getByDisplayValue("帮我批准")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "full" } });
    expect(readMode(props.app)).toBe("full");
    expect(props.run).not.toHaveBeenCalled();
  });
  it("offers one-tap approval, discard and undo without typing", () => {
    const props = fixture();
    const { rerender } = render(React.createElement(ApprovalBar, { ...props, action: "review" }));
    fireEvent.click(screen.getByText("批准写入"));
    fireEvent.click(screen.getByText("放弃"));
    rerender(React.createElement(ApprovalBar, { ...props, action: "undo" }));
    fireEvent.click(screen.getByText("撤销"));
    expect(props.run.mock.calls).toEqual([["确认写入"], ["取消修改"], ["撤销改稿"]]);
    rerender(React.createElement(ApprovalBar, { ...props, action: "review", busy: true }));
    fireEvent.click(screen.getByText("批准写入"));
    expect(props.run).toHaveBeenCalledTimes(3);
  });
  it("only permits strict additions in append mode and falls back on unknown preferences", () => {
    const { app } = fixture();
    app.saveLocalStorage("key", "unexpected");
    expect(readMode(app)).toBe("ask");
    expect(automatic("append", "", "开始")).toBe(true);
    expect(automatic("append", "原文", "原文追加")).toBe(true);
    expect(automatic("append", "原文", "新文")).toBe(false);
    expect(automatic("append", "原文", "原")).toBe(false);
    expect(automatic("ask", "原文", "原文追加")).toBe(false);
  });
});
