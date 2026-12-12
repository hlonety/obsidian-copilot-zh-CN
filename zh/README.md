# Copilot 简体中文（非官方）

2026-12-12 起基于 [Logan Yang 的 Copilot](https://github.com/logancyang/obsidian-copilot) 制作，沿用 [AGPL-3.0](../LICENSE)。每次发布的变更日期及对应源码见 Release 和 Git 标签。本分支提供简体中文界面和当前笔记改稿功能。

## 在手机或电脑上改稿

预发布版 `4.1.3-zh.3` 基于官方 4.1.2。在 BRAT 中添加 `hlonety/obsidian-copilot-zh-CN` 并选择这个版本。请先用一篇不含隐私信息的测试笔记试用。

1. 打开一篇 Markdown 笔记，进入快速聊天，确认已附加当前笔记且已选好模型。
2. 空白笔记也可以直接发送「你能向文档中写入一首春天的诗吗」。已有内容时可以说「帮我把当前笔记按日期整理成表格」或「请在文末加一个总结」。发送后会把笔记正文和要求交给当前快速聊天模型，可能产生费用。开头的 YAML 属性保留在本地。说「把上面的回答写入当前笔记」时还会引用上一条 AI 回复。
3. 在聊天里核对文件名和增删内容。可以继续回复「再精简一点」，或者发「取消修改」。改稿预览会进入聊天记录，开启自动保存时可能保存到库中。
4. 回复「确认写入」才会备份并保存。写入后可紧接着回复「撤销改稿」。如果切换了对话或重启了插件，在原笔记用命令面板运行「Copilot: 撤销上次 AI 改稿」。只能自动撤销最近一次改稿。

文字改稿使用中文指令匹配，一次处理当前一篇笔记。切换笔记、原文改变或备份失败时会停止写入。若消息被当作普通聊天，请明确写出「修改当前笔记」和具体要求。命令面板和 `/改笔记` 仍可打开独立改稿窗口。

原文以明文 JSON 保存在库配置目录下的 `copilot-edit-backups/`，默认位置为 `.obsidian/copilot-edit-backups/`。每次改稿留一份，不自动清理。同步或分享配置目录时请注意隐私。长笔记受模型输出长度限制，建议先用短笔记验证。

在 Obsidian 中选择简体中文后重启。保留原插件 ID copilot，无法与原版同时启用。更新前备份插件目录，退出 Obsidian 后替换 main.js、styles.css 和 manifest.json，保留 data.json。官方社区更新可能覆盖汉化。BRAT 仓库为 hlonety/obsidian-copilot-zh-CN。

每月 1 日和 16 日北京时间 10:23 检查官方稳定版本。仅下载新版本，构建通过后发布。词典按英文原文匹配，未覆盖的界面保留英文。zh-report.json 中 missing 包含品牌名、代码和文本片段等候选项，需人工核对后补译。未启用付费翻译服务。

从仓库根目录使用 Node 22，执行 npm ci --ignore-scripts、node --test scripts/zh/test.mjs、npm run build:tailwind、node scripts/zh/build.mjs、node scripts/mobile-load-smoke.cjs。上游 npm run build 仍构建英文原版。翻译脚本仅在打包时处理界面源码，模板插值按原顺序写为 ${0}、${1} 等。
