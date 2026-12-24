#!/usr/bin/env node
/**
 * Meta Quest 3 USB 接続ヘルパー
 * - adb reverse で Quest 3 側の localhost:5173 を Mac の開発サーバーへ転送
 * - Quest 3 ブラウザでは http://localhost:5173 が Secure Context (WebXR 有効) として扱われるため
 *   自己署名証明書の警告なしで WebXR と Chrome DevTools リモートデバッグを利用可能
 */
import { execSync, spawnSync } from "node:child_process";

const PORT = Number(process.env.PORT || 5173);

function hasAdb() {
  const res = spawnSync("which", ["adb"], { encoding: "utf8" });
  return res.status === 0;
}

if (!hasAdb()) {
  console.error("adb が見つかりません。Homebrew で以下を実行してインストールしてください:");
  console.error("  brew install --cask android-platform-tools");
  process.exit(1);
}

try {
  const devicesOut = execSync("adb devices", { encoding: "utf8" });
  const lines = devicesOut
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("*"));

  if (lines.length === 0) {
    console.error("接続された Quest デバイスが見つかりません。");
    console.error("1. Quest 3 で開発者モード (Meta Horizon アプリ) を有効化");
    console.error("2. USB-C ケーブルで Mac と接続し、ヘッドセット内の USB デバッグ許可を承認");
    process.exit(1);
  }

  console.log("検出デバイス:\n" + lines.map((l) => "  " + l).join("\n"));
  execSync(`adb reverse tcp:${PORT} tcp:${PORT}`, { stdio: "inherit" });
  console.log(`\nポート転送を設定しました: Quest localhost:${PORT} -> Mac localhost:${PORT}`);
  console.log("次の手順:");
  console.log("  1. 別ターミナルで `npm run dev:http`（または `npm run dev`）を起動");
  console.log(`  2. Quest 3 の Meta Quest Browser で http://localhost:${PORT} を開く`);
  console.log("  3. Mac の Chrome で chrome://inspect/#devices を開くとリモートデバッグ可能");
} catch (err) {
  console.error("adb reverse の実行に失敗しました:", err.message);
  process.exit(1);
}
