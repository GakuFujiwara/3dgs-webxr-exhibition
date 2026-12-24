export type PerfPresetId = "performance" | "ultra" | "balanced";

export interface PerfPreset {
  id: PerfPresetId;
  label: string;
  /** XR フレームバッファの解像度倍率（Quest 3 は 0.55〜0.75 が最も高効率） */
  frameBufferScaleFactor: number;
  /** Quest 3 Fixed Foveated Rendering 強度 (0.0〜1.0) */
  fixedFoveation: number;
  /** ガウス描画の標準偏差上限（低いほどオーバードロー削減） */
  maxStdDev: number;
  /** 極薄スプラットのカット閾値 */
  minAlpha: number;
  /** 1スプラットあたりの最大ピクセル半径（巨大スプラットの塗りつぶし負荷を制限） */
  maxPixelRadius: number;
  /** 視錐台外のクリップ係数 */
  clipXY: number;
  /** ソート最小間隔 (ms) */
  minSortIntervalMs: number;
  /** 動的 LoD のターゲットスプラット倍率 */
  lodSplatScale: number;
  /** 動的 LoD の最小ピクセルサイズ閾値 */
  lodRenderScale: number;
  /** 視野中心のフル解像度コーン角度 (deg) */
  coneFov0: number;
  /** 周辺減衰コーン角度 (deg) */
  coneFov: number;
  /** 周辺部の LoD 倍率 */
  coneFoveate: number;
  /** 背後スプラットの LoD 倍率 */
  behindFoveate: number;
  /** デスクトップ表示時の最大 DPR */
  desktopMaxDpr: number;
}

export const PERF_PRESETS: Record<PerfPresetId, PerfPreset> = {
  performance: {
    id: "performance",
    label: "Performance (Quest 3 推奨)",
    frameBufferScaleFactor: 0.7,
    fixedFoveation: 1.0,
    maxStdDev: Math.sqrt(6),
    minAlpha: 2 / 255,
    maxPixelRadius: 256,
    clipXY: 1.2,
    minSortIntervalMs: 16,
    lodSplatScale: 0.85,
    lodRenderScale: 2.0,
    coneFov0: 75,
    coneFov: 110,
    coneFoveate: 0.35,
    behindFoveate: 0.15,
    desktopMaxDpr: 1.5,
  },
  ultra: {
    id: "ultra",
    label: "Ultra FPS (超軽量・大規模向け)",
    frameBufferScaleFactor: 0.55,
    fixedFoveation: 1.0,
    maxStdDev: Math.sqrt(5),
    minAlpha: 4 / 255,
    maxPixelRadius: 192,
    clipXY: 1.15,
    minSortIntervalMs: 24,
    lodSplatScale: 0.6,
    lodRenderScale: 3.0,
    coneFov0: 65,
    coneFov: 100,
    coneFoveate: 0.25,
    behindFoveate: 0.1,
    desktopMaxDpr: 1.0,
  },
  balanced: {
    id: "balanced",
    label: "Balanced (高精細)",
    frameBufferScaleFactor: 0.85,
    fixedFoveation: 0.75,
    maxStdDev: Math.sqrt(8),
    minAlpha: 1 / 255,
    maxPixelRadius: 384,
    clipXY: 1.35,
    minSortIntervalMs: 8,
    lodSplatScale: 1.0,
    lodRenderScale: 1.25,
    coneFov0: 90,
    coneFov: 120,
    coneFoveate: 0.45,
    behindFoveate: 0.2,
    desktopMaxDpr: 2.0,
  },
};

export interface ExhibitConfig {
  id: string;
  name: string;
  url: string;
  /** SplatMesh の配置位置 [x, y, z] */
  position: [number, number, number];
  /** SplatMesh の回転 [rx, ry, rz] (rad) */
  rotation: [number, number, number];
  /** SplatMesh のスケール */
  scale: number;
  /** VR (local-floor) 開始時のリグ位置 [x, y, z] */
  vrStartPosition: [number, number, number];
  /** VR 開始時の水平向き (rad) */
  vrStartYaw: number;
  /** デスクトッププレビュー時のカメラ初期位置 */
  desktopCamera: [number, number, number];
  /** デスクトッププレビュー時の注視点 */
  desktopTarget: [number, number, number];
  /** 展示モード時の安全移動半径 (m) */
  boundsRadius: number;
  /** 指定点数を超えた場合のみ動的 LoD ツリーを構築 */
  lodAbove: number;
}

/**
 * 展示作品リスト
 * 新しい 3DGS データ (.spz / .sog / .rad) を webxr/public/splats/ に配置してここへ追加します。
 */
export const EXHIBITS: ExhibitConfig[] = [
  {
    id: "beige-man",
    name: "Beige Man (.spz)",
    url: "./splats/beige_man.spz",
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: 1.0,
    vrStartPosition: [0, 0, 1.35],
    vrStartYaw: 0,
    desktopCamera: [0.35, 1.05, 1.55],
    desktopTarget: [0, 0.65, 0],
    boundsRadius: 3.0,
    lodAbove: 300_000,
  },
  {
    id: "lens-stool",
    name: "Camera Lens & Stool (.spz)",
    url: "./splats/lens_stool.spz",
    position: [0, 0.95, 0],
    rotation: [0, 0, 0],
    scale: 1.0,
    vrStartPosition: [0, 0, 0.72],
    vrStartYaw: 0,
    desktopCamera: [0.22, 1.18, 0.42],
    desktopTarget: [0, 1.04, 0],
    boundsRadius: 2.5,
    lodAbove: 300_000,
  },
  {
    id: "static-spz",
    name: "Static Optimized (.spz / 3.6MB)",
    url: "./splats/static_optimized.spz",
    position: [0, 0, 0],
    rotation: [Math.PI / 2, 0, 0],
    scale: 1.0,
    vrStartPosition: [0.06, -0.65, 1.35],
    vrStartYaw: 0,
    desktopCamera: [0.06, 0.98, 1.24],
    desktopTarget: [0.06, 0.13, -0.11],
    boundsRadius: 4.0,
    lodAbove: 300_000,
  },
  {
    id: "static-sog",
    name: "Static Optimized (.sog / 2.8MB 最軽量)",
    url: "./splats/static_optimized.sog",
    position: [0, 0, 0],
    rotation: [Math.PI / 2, 0, 0],
    scale: 1.0,
    vrStartPosition: [0.06, -0.65, 1.35],
    vrStartYaw: 0,
    desktopCamera: [0.06, 0.98, 1.24],
    desktopTarget: [0.06, 0.13, -0.11],
    boundsRadius: 4.0,
    lodAbove: 300_000,
  },
];
