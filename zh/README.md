# Copilot 简体中文（非官方）

2026-12-12 起基于 [Logan Yang 的 Copilot](https://github.com/logancyang/obsidian-copilot) 制作，沿用 [AGPL-3.0](../LICENSE)。每次发布的变更日期及对应源码见 Release 和 Git 标签。本分支提供简体中文界面和当前笔记改稿功能。

## 在手机或电脑上改稿

预发布版 `4.1.3-zh.1` 基于官方 4.1.2。在 BRAT 中添加 `hlonety/obsidian-copilot-zh-CN` 并明确选择这个版本。请先用一篇不含隐私信息的测试笔记试用。

1. 在 Copilot 中配置可用的快速聊天模型，打开要修改的 Markdown 笔记。
2. 用命令面板运行「Copilot: 改当前笔记」，或在快速聊天点「改当前笔记」。也可以输入 `/改笔记 按日期分组并整理成待办清单` 后发送。
3. 核对文件路径和模型。点击「生成预览」会把当前笔记的完整正文及修改要求发送给显示的模型服务，可能产生费用。开头的 YAML 属性保留在本地。不会读取链接指向的其他文件、附件或聊天记录。
4. 逐段核对新增和删除内容，特别留意双链、代码块及任务状态。点击「确认写入」才会替换原文。可以关闭窗口放弃预览。模型返回格式不符、输出截断、原文已改变或备份失败时会停止写入。
5. 在完成页点「撤销改稿」，或在原笔记运行「Copilot: 撤销上次 AI 改稿」，再点「恢复原文」。仅能自动撤销最近一次改稿。后续修改、移动或重命名笔记会阻止自动撤销。

原文以明文 JSON 保存在库配置目录下的 `copilot-edit-backups/`，默认位置为 `.obsidian/copilot-edit-backups/`。每次改稿留一份，不自动清理。同步或分享配置目录时请注意隐私。长笔记受模型输出长度限制，建议先用短笔记验证。

在 Obsidian 中选择简体中文后重启。保留原插件 ID copilot，无法与原版同时启用。更新前备份插件目录，退出 Obsidian 后替换 main.js、styles.css 和 manifest.json，保留 data.json。官方社区更新可能覆盖汉化。BRAT 仓库为 hlonety/obsidian-copilot-zh-CN。

每月 1 日和 16 日北京时间 10:23 检查官方稳定版本。仅下载新版本，构建通过后发布。词典按英文原文匹配，未覆盖的界面保留英文。zh-report.json 中 missing 包含品牌名、代码和文本片段等候选项，需人工核对后补译。未启用付费翻译服务。

从仓库根目录使用 Node 22，执行 npm ci --ignore-scripts、node --test scripts/zh/test.mjs、npm run build:tailwind、node scripts/zh/build.mjs、node scripts/mobile-load-smoke.cjs。上游 npm run build 仍构建英文原版。翻译脚本仅在打包时处理界面源码，模板插值按原顺序写为 ${0}、${1} 等。
