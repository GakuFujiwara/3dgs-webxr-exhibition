#!/usr/bin/env node
/**
 * webxr/dist/ を gh-pages ブランチへ強制プッシュする軽量デプロイスクリプト
 * (外部依存なし・git worktree/一時リポジトリでクリーンにデプロイ)
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const distDir = path.join(root, "dist");

if (!fs.existsSync(distDir)) {
  console.error("dist/ が見つかりません。先に `npm run build` を実行してください。");
  process.exit(1);
}

const remoteUrl = execSync("git remote get-url origin", { cwd: root, encoding: "utf8" }).trim();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gh-pages-"));

try {
  fs.cpSync(distDir, tmpDir, { recursive: true });
  fs.writeFileSync(path.join(tmpDir, ".nojekyll"), "");

  const run = (cmd) => execSync(cmd, { cwd: tmpDir, stdio: "inherit" });
  run("git init -b gh-pages");
  run("git add -A");
  run('git commit -m "Deploy WebXR build to GitHub Pages"');
  run(`git remote add origin ${JSON.stringify(remoteUrl)}`);
  run("git push -f origin gh-pages");
  console.log("\nDeployed dist/ to gh-pages branch.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
