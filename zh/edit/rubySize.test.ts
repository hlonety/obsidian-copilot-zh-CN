import { resizeRuby } from "./rubySize";

describe("rubySize", () => {
  describe("resizeRuby()", () => {
    const request = "把拼音的字体放大些，太小了";
    const source = "<ruby>对<rt>duì</rt>酒<rt>jiǔ</rt></ruby>";
    const resized = source.replace(/<rt>/g, '<rt style="font-size:0.8em">');
    it("enlarges the pinyin in a blockquoted poem without changing its text or spacing", () => {
      const text = "> " + source + "，" + source + "！\r\n";
      expect(resizeRuby(text, request)).toBe("> " + resized + "，" + resized + "！\r\n");
      expect(resizeRuby(resized, request)).toBe(resized);
    });
    it("preserves unrelated attributes, style properties and larger existing sizes", () => {
      const old = `<ruby class="a">甲<rt lang="zh" style='color:red; font-size: 0.6em !important; background:pink'>jiǎ</rt>乙<rt style="font-size:1em">yǐ</rt></ruby>`;
      expect(resizeRuby(old, request)).toBe(old.replace("0.6em", "0.8em"));
    });
    it("honors an explicit size and does not confuse data-style with style", () => {
      const old = '<ruby>字<rt data-style="font-size:2em" style="color:red">zì</rt></ruby>';
      expect(resizeRuby(old, "帮我把拼音字号调到0.9em")).toBe(
        old.replace("color:red", "color:red;font-size:0.9em")
      );
    });
    it("skips frontmatter, orphan tags, comments, inline code and fenced examples", () => {
      const prefix = [
        "\uFEFF---",
        "title: " + source,
        "---",
        "<rt>outside</rt>",
        "<!-- " + source + " -->",
        "`" + source + "`",
        "``code ` " + source + "``",
        "```html",
        source,
        "```",
        "> ~~~html",
        "> " + source,
        "> ~~~",
        "",
      ].join("\n");
      expect(resizeRuby(prefix + source, request)).toBe(prefix + resized);
    });
    it("skips unfinished fences", () => {
      expect(resizeRuby(source + "\n```\n" + source, request)).toBe(resized + "\n```\n" + source);
    });
    it.each([
      "怎么调大拼音字号？",
      "不要放大拼音",
      "把拼音放大，再翻译成英语",
      "把拼音调到99em",
      "只放大第三段拼音",
      "把正文字体放大些",
    ])("defers %s", (text) => {
      expect(resizeRuby(source, text)).toBeUndefined();
    });
    it("defers notes with no ruby annotation", () => {
      expect(resizeRuby("汉字 (hàn zì)", request)).toBeUndefined();
    });
  });
});
