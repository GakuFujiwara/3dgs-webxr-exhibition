import type { SparkRenderer } from "@sparkjsdev/spark";
import * as THREE from "three";

const UPDATE_INTERVAL_MS = 500;
const VR_CANVAS_W = 420;
const VR_CANVAS_H = 56;

/**
 * 低オーバーヘッドのパフォーマンス計測モニター（PC DOM + VR 空間内 数値専用HUD）
 * - 500ms ごとにのみ描画・更新し、通常フレームの負荷をほぼゼロに抑える
 * - VR 中は DOM を一切触らず、背景なしの数値テキストのみを 3D 空間に重ねて表示
 */
export class PerfMonitor {
  private readonly elFps: HTMLElement;
  private readonly elMs: HTMLElement;
  private readonly elSplats: HTMLElement;
  private readonly elXr: HTMLElement;

  // VR 空間内オーバーレイ（背景なし・数値のみ）
  readonly vrObject: THREE.Mesh;
  private readonly vrCanvas: HTMLCanvasElement;
  private readonly vrCtx: CanvasRenderingContext2D;
  private readonly vrTexture: THREE.CanvasTexture;

  private frames = 0;
  private accumMs = 0;
  private lastSampleTime = performance.now();
  private lastReportTime = performance.now();
  private domEnabled = true;
  private vrVisible = true;
  private lastRenderedText = "";

  constructor() {
    this.elFps = document.getElementById("stat-fps")!;
    this.elMs = document.getElementById("stat-ms")!;
    this.elSplats = document.getElementById("stat-splats")!;
    this.elXr = document.getElementById("stat-xr")!;

    this.vrCanvas = document.createElement("canvas");
    this.vrCanvas.width = VR_CANVAS_W;
    this.vrCanvas.height = VR_CANVAS_H;
    this.vrCtx = this.vrCanvas.getContext("2d")!;

    this.vrTexture = new THREE.CanvasTexture(this.vrCanvas);
    this.vrTexture.generateMipmaps = false;
    this.vrTexture.minFilter = THREE.LinearFilter;
    this.vrTexture.magFilter = THREE.LinearFilter;
    this.vrTexture.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(0.165, 0.022);
    const mat = new THREE.MeshBasicMaterial({
      map: this.vrTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.vrObject = new THREE.Mesh(geo, mat);
    // 視界ギリギリの右下・手前（距離 0.65m）へ配置
    this.vrObject.position.set(0.23, -0.24, -0.65);
    this.vrObject.renderOrder = 9999;
    this.vrObject.frustumCulled = false;
    this.vrObject.visible = false;
  }

  setEnabled(enabled: boolean): void {
    this.domEnabled = enabled;
    this.vrVisible = enabled;
    if (!enabled) {
      this.vrObject.visible = false;
    }
  }

  toggleVrVisible(): boolean {
    this.vrVisible = !this.vrVisible;
    if (!this.vrVisible) {
      this.vrObject.visible = false;
    }
    return this.vrVisible;
  }

  setXrSummary(scale: number, foveation: number, resolution?: string): void {
    const base = `${Math.round(scale * 100)}% / FFR ${Math.round(foveation * 100)}%`;
    this.elXr.textContent = resolution ? `${base} (${resolution})` : base;
  }

  tick(renderer: THREE.WebGLRenderer, spark: SparkRenderer): void {
    const inVr = renderer.xr.isPresenting;
    const shouldShowVr = inVr && this.vrVisible;
    if (this.vrObject.visible !== shouldShowVr) {
      this.vrObject.visible = shouldShowVr;
    }

    if (!shouldShowVr && (inVr || !this.domEnabled)) return;

    const now = performance.now();
    const frameMs = now - this.lastSampleTime;
    this.lastSampleTime = now;

    if (frameMs > 0 && frameMs < 1000) {
      this.frames++;
      this.accumMs += frameMs;
    }

    if (now - this.lastReportTime < UPDATE_INTERVAL_MS) return;
    this.lastReportTime = now;

    if (this.frames > 0) {
      const avgMs = this.accumMs / this.frames;
      const fps = 1000 / avgMs;
      const splats = spark.activeSplats;

      if (shouldShowVr) {
        this.drawVrText(fps, avgMs, splats);
      } else if (this.domEnabled) {
        this.elFps.textContent = fps.toFixed(0);
        this.elMs.textContent = avgMs.toFixed(1);
        this.elSplats.textContent =
          splats >= 1_000_000
            ? `${(splats / 1_000_000).toFixed(2)}M`
            : `${Math.round(splats / 1000)}k`;
      }
    }

    this.frames = 0;
    this.accumMs = 0;
  }

  private drawVrText(fps: number, avgMs: number, splats: number): void {
    const fpsStr = fps.toFixed(0);
    const msStr = avgMs.toFixed(1);
    const splatsStr = splats >= 1_000_000
      ? `${(splats / 1_000_000).toFixed(2)}M`
      : `${Math.round(splats / 1000)}k`;

    const key = `${fpsStr}|${msStr}|${splatsStr}`;
    if (key === this.lastRenderedText) return;
    this.lastRenderedText = key;

    const ctx = this.vrCtx;
    ctx.clearRect(0, 0, VR_CANVAS_W, VR_CANVAS_H);

    ctx.font = "400 22px system-ui, -apple-system, 'Helvetica Neue', sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";

    const text = `${fpsStr} fps  ${msStr} ms  ${splatsStr}`;
    const x = VR_CANVAS_W - 8;
    const y = VR_CANVAS_H * 0.5;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);

    this.vrTexture.needsUpdate = true;
  }
}
