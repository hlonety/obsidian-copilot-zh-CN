# Copilot 简体中文（非官方）

2026-12-12 起基于 [Logan Yang 的 Copilot](https://github.com/logancyang/obsidian-copilot) 制作，沿用 [AGPL-3.0](../LICENSE)。每次发布的变更日期及对应源码见 Release 和 Git 标签。仅添加界面翻译、构建脚本和发布流程。

在 Obsidian 中选择简体中文后重启。保留原插件 ID copilot，无法与原版同时启用。更新前备份插件目录，退出 Obsidian 后替换 main.js、styles.css 和 manifest.json，保留 data.json。官方社区更新可能覆盖汉化。BRAT 仓库为 hlonety/obsidian-copilot-zh-CN。

每月 1 日和 16 日北京时间 10:23 检查官方稳定版本。仅下载新版本，构建通过后发布。词典按英文原文匹配，未覆盖的界面保留英文。zh-report.json 中 missing 包含品牌名、代码和文本片段等候选项，需人工核对后补译。未启用付费翻译服务。

从仓库根目录使用 Node 22，执行 npm ci --ignore-scripts、node --test scripts/zh/test.mjs、npm run build:tailwind、node scripts/zh/build.mjs、node scripts/mobile-load-smoke.cjs。上游 npm run build 仍构建英文原版。翻译脚本仅在打包时处理界面源码，模板插值按原顺序写为 ${0}、${1} 等。
