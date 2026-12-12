import { getFrontMatterInfo } from "obsidian";

function requestedSize(instruction: string) {
  const task = instruction
    .replace(/\s+/g, "")
    .replace(/^(?:请|麻烦)?(?:你)?(?:直接)?(?:帮我|给我|替我)?(?:把|将)?/, "")
    .replace(/(?:[，,。]?太小了)?[。！!]*$/, "");
  const subject = "(?:全部|所有|全文的?)?(?:拼音|注音)(?:的)?(?:字体大小|字体|字号|大小)?";
  const enlarge = "(?:放大|调大|增大|加大|变大|大)(?:一些|一点儿?|点儿?|些)?";
  if (new RegExp("^(?:" + subject + enlarge + "|" + enlarge + subject + ")$").test(task)) {
    return { size: 0.8, minimum: true };
  }
  const explicit = new RegExp(
    "^" + subject + "(调大|放大|调整|设置|修改|改|调|设)?(?:到|成|为|至)(\\d+(?:\\.\\d+)?)em$",
    "i"
  ).exec(task);
  if (!explicit) return;
  const size = Number(explicit[2]);
  if (size >= 0.5 && size <= 2) return { size, minimum: /^(调大|放大)$/.test(explicit[1]) };
}

function resizeTag(tag: string, size: number, minimum: boolean) {
  const style = /\sstyle\s*=\s*(["'])(.*?)\1/i.exec(tag);
  const desired = "font-size:" + size + "em";
  if (!style) {
    if (/\sstyle\s*=/i.test(tag)) return tag;
    return tag.slice(0, -1) + ' style="' + desired + '">';
  }
  const css = style[2];
  const start = style.index + style[0].length - css.length - 1;
  const changed = /(?:^|;)\s*font-size\s*:/i.test(css)
    ? css.replace(
        /(^|;)(\s*font-size\s*:\s*)([\d.]+)(em|%)(?=\s*(?:!important\s*)?(?:;|$))/gi,
        (match: string, sep: string, key: string, value: string, unit: string) => {
          const prev = Number(value) / (unit === "%" ? 100 : 1);
          return prev === size || (minimum && prev > size) ? match : sep + key + size + "em";
        }
      )
    : css + (css && !css.trimEnd().endsWith(";") ? ";" : "") + desired;
  return tag.slice(0, start) + changed + tag.slice(start + css.length);
}

export function resizeRuby(text: string, instruction: string): string | undefined {
  const target = requestedSize(instruction);
  if (!target) return;
  const offset = text.startsWith("\uFEFF") ? 1 : 0;
  const start = offset + getFrontMatterInfo(text.slice(offset)).contentStart;
  const tokens =
    /^(?: {0,3}>[ \t]?)* {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^(?: {0,3}>[ \t]?)* {0,3}\1[`~]*[ \t]*\r?$|(?![\s\S]))|(`+)[^\n]*?\2(?!`)|<!--[\s\S]*?-->|<(pre|code)\b[^>]*>[\s\S]*?<\/\3>|<ruby(?:\s[^>]*)?>[\s\S]*?<\/ruby>/gim;
  let found = false;
  const body = text.slice(start).replace(tokens, (token) => {
    if (!/^<ruby[\s>]/i.test(token)) return token;
    return token.replace(/<rt(?:\s[^>]*)?>/gi, (tag) => {
      found = true;
      return resizeTag(tag, target.size, target.minimum);
    });
  });
  return found ? text.slice(0, start) + body : undefined;
}
