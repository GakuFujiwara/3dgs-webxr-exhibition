/**
 * PC ブラウザ上での Meta Quest 3 WebXR エミュレーション (Meta 公式 IWER)
 * - 開発時 (import.meta.env.DEV) かつ `?emulate=1` 指定時のみ動的ロード
 * - 本番ビルド (`npm run build`) では完全に tree-shaking されバンドルに含まれない
 */
export async function maybeInstallQuestEmulator(): Promise<boolean> {
  if (!import.meta.env.DEV) return false;

  const params = new URLSearchParams(window.location.search);
  if (!params.has("emulate")) return false;

  const { XRDevice, metaQuest3 } = await import("iwer");
  const xrDevice = new XRDevice(metaQuest3);
  xrDevice.installRuntime({ forceInstall: true });
  xrDevice.ipd = 0.063;
  xrDevice.stereoEnabled = params.get("stereo") === "1";

  console.info("[IWER] Meta Quest 3 WebXR エミュレータを有効化しました");
  return true;
}
