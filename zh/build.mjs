/* eslint-disable obsidianmd/no-nodejs-modules -- Node-only build tooling */
import process from "node:process";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
const path = "apps/obsidian/esbuild.config.mjs";
const config = readFileSync(path, "utf8");
if (config.split("plugins: [").length !== 2) throw Error("Review upstream build config");
const out = "apps/obsidian/esbuild.zh.mjs";
writeFileSync(
  out,
  'import zh from "../../zh/localize.mjs";\n' + config.replace("plugins: [", "plugins: [zh,"),
  { flag: "wx" }
);
try {
  execFileSync(process.execPath, [out, "production"], { stdio: "inherit" });
} finally {
  unlinkSync(out);
}
