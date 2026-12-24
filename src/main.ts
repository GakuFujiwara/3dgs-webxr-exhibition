import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SparkRenderer, SparkXr, SplatMesh } from "@sparkjsdev/spark";
import {
  EXHIBITS,
  PERF_PRESETS,
  type ExhibitConfig,
  type PerfPreset,
  type PerfPresetId,
} from "./config";
import { maybeInstallQuestEmulator } from "./emulator";
import { PerfMonitor } from "./perfMonitor";
import { XrExhibitionControls } from "./xrControls";

async function bootstrap(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const exhibitionMode = params.get("exhibition") === "1";
  const mrMode = params.get("mode") === "mr";
  const smoothTurn = params.get("turn") === "smooth";
  const customUrl = params.get("url");
  const targetHz = Number(params.get("hz") || 0);

  const presetParam = params.get("preset") as PerfPresetId | null;
  let currentPreset: PerfPreset =
    (presetParam && PERF_PRESETS[presetParam]) || PERF_PRESETS.performance;

  // 開発時 ?emulate=1 の場合は SparkXr 初期化より前にエミュレータをインストール
  const emulated = await maybeInstallQuestEmulator();

  // DOM 要素参照
  const canvas = document.getElementById("xr-canvas") as HTMLCanvasElement;
  const hud = document.getElementById("hud") as HTMLElement;
  const loadingEl = document.getElementById("loading") as HTMLElement;
  const loadingText = document.getElementById("loading-text") as HTMLElement;
  const loadingFill = document.getElementById("loading-fill") as HTMLElement;
  const xrBadge = document.getElementById("xr-badge") as HTMLElement;
  const xrEnterBtn = document.getElementById("xr-enter-btn") as HTMLButtonElement;
  const selExhibit = document.getElementById("sel-exhibit") as HTMLSelectElement;
  const selPreset = document.getElementById("sel-preset") as HTMLSelectElement;
  const btnReset = document.getElementById("btn-reset") as HTMLButtonElement;
  const btnToggleHud = document.getElementById("btn-toggle-hud") as HTMLButtonElement;

  if (exhibitionMode) {
    hud.classList.add("hidden");
  }

  // --- 1. Three.js Renderer (Quest 3 最速構成) ---
  // antialias: false は SparkJS + Quest 3 での必須最適化（MSAA は 3DGS に不要かつ GPU 帯域を圧迫）
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: mrMode,
    depth: true,
    stencil: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, currentPreset.desktopMaxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  if (!mrMode) {
    scene.background = new THREE.Color(0x000000);
  }

  // cameraRig を親にして VR 移動・回転・リセットをクリーンに制御
  const cameraRig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.05,
    200
  );
  cameraRig.add(camera);
  scene.add(cameraRig);

  // --- 2. SparkRenderer (WebXR 最適化) ---
  const spark = new SparkRenderer({
    renderer,
    preUpdate: false, // WebXR でレンダリングを最速完了させるための推奨設定
    sortRadial: true, // ヘッドセット回転時のソート安定性向上
    maxStdDev: currentPreset.maxStdDev,
    minAlpha: currentPreset.minAlpha,
    maxPixelRadius: currentPreset.maxPixelRadius,
    clipXY: currentPreset.clipXY,
    minSortIntervalMs: currentPreset.minSortIntervalMs,
    lodSplatScale: currentPreset.lodSplatScale,
    lodRenderScale: currentPreset.lodRenderScale,
    coneFov0: currentPreset.coneFov0,
    coneFov: currentPreset.coneFov,
    coneFoveate: currentPreset.coneFoveate,
    behindFoveate: currentPreset.behindFoveate,
  });
  scene.add(spark);

  // --- 3. デスクトップ用 OrbitControls ---
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.08;
  orbit.screenSpacePanning = false;
  orbit.minPolarAngle = 0.08;
  orbit.maxPolarAngle = Math.PI * 0.92;

  // --- 4. 作品リストのセットアップ ---
  const exhibits: ExhibitConfig[] = customUrl
    ? [
        {
          ...EXHIBITS[0],
          id: "custom",
          name: `Custom (${customUrl.split("/").pop() ?? customUrl})`,
          url: customUrl,
        },
        ...EXHIBITS,
      ]
    : EXHIBITS;

  for (const item of exhibits) {
    const opt = document.createElement("option");
    opt.value = item.id;
    opt.textContent = item.name;
    selExhibit.appendChild(opt);
  }
  selPreset.value = currentPreset.id;

  let currentExhibit: ExhibitConfig = exhibits[0];
  let currentSplat: SplatMesh | null = null;
  let loadToken = 0;

  const perfMonitor = new PerfMonitor();
  perfMonitor.setEnabled(!exhibitionMode);
  perfMonitor.setXrSummary(currentPreset.frameBufferScaleFactor, currentPreset.fixedFoveation);
  camera.add(perfMonitor.vrObject);

  function resetView(): void {
    if (renderer.xr.isPresenting) {
      cameraRig.position.set(...currentExhibit.vrStartPosition);
      cameraRig.rotation.set(0, currentExhibit.vrStartYaw, 0);
    } else {
      cameraRig.position.set(0, 0, 0);
      cameraRig.rotation.set(0, 0, 0);
      camera.position.set(...currentExhibit.desktopCamera);
      orbit.target.set(...currentExhibit.desktopTarget);
      orbit.update();
    }
  }

  // --- 5. Quest 3 コントローラー制御 (ゼロアロケーション) ---
  const xrControls = new XrExhibitionControls(cameraRig, camera, {
    moveSpeed: 1.25,
    sprintMultiplier: 2.2,
    snapAngleRad: Math.PI / 6, // 30°
    smoothTurn,
    smoothTurnSpeed: 1.6,
    allowVerticalAdjust: !exhibitionMode,
    boundsCenter: new THREE.Vector3(...currentExhibit.desktopTarget),
    boundsRadius: exhibitionMode ? currentExhibit.boundsRadius : 0,
    onReset: resetView,
    onTogglePerf: () => {
      perfMonitor.toggleVrVisible();
    },
  });

  // --- 6. SparkXr セッション管理 ---
  const sparkXr = new SparkXr({
    renderer,
    element: xrEnterBtn,
    button: {
      enterVrText: mrMode ? "Enter MR" : "Enter VR",
      exitVrText: "Exit VR",
      enterArText: "Enter MR",
      exitArText: "Exit MR",
    },
    mode: mrMode ? "ar" : "vr",
    referenceSpaceType: "local-floor",
    fixedFoveation: currentPreset.fixedFoveation,
    frameBufferScaleFactor: currentPreset.frameBufferScaleFactor,
    enableHands: false,
    onReady: (supported) => {
      if (supported) {
        xrBadge.textContent = emulated ? "XR (emu)" : mrMode ? "MR" : "VR";
      } else {
        xrBadge.textContent = "desktop";
      }
    },
    onEnterXr: async () => {
      orbit.enabled = false;
      hud.classList.add("hidden");
      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);
      resetView();

      // Quest 3 の実解像度・ネイティブ倍率をログ＆HUDへ反映
      const session = renderer.xr.getSession();
      const binding = renderer.xr.getBinding?.() as
        | (XRWebGLBinding & { nativeProjectionScaleFactor?: number })
        | undefined;
      const baseLayer = session?.renderState.baseLayer as
        | { framebufferWidth?: number; framebufferHeight?: number }
        | undefined;
      const layers = (session?.renderState as XRRenderState & {
        layers?: Array<{ textureWidth?: number; textureHeight?: number }>;
      })?.layers;
      const proj = layers?.[0];
      const w = proj?.textureWidth ?? baseLayer?.framebufferWidth ?? 0;
      const h = proj?.textureHeight ?? baseLayer?.framebufferHeight ?? 0;
      const nativeScale = binding?.nativeProjectionScaleFactor;
      console.info(
        `[WebXR] layer=${w}x${h}, scale=${currentPreset.frameBufferScaleFactor}, ffr=${currentPreset.fixedFoveation}, nativeScale=${nativeScale ?? "n/a"}`
      );
      if (w > 0 && h > 0) {
        perfMonitor.setXrSummary(
          currentPreset.frameBufferScaleFactor,
          currentPreset.fixedFoveation,
          `${w}×${h}`
        );
      }

      // Quest 3 のリフレッシュレート要求 (例: ?hz=90 or ?hz=72)
      if (session && targetHz > 0 && "supportedFrameRates" in session && "updateTargetFrameRate" in session) {
        const rates = (session as XRSession & { supportedFrameRates?: Float32Array }).supportedFrameRates;
        if (rates && Array.from(rates).includes(targetHz)) {
          try {
            await (session as XRSession & { updateTargetFrameRate: (r: number) => Promise<void> }).updateTargetFrameRate(targetHz);
          } catch {
            // 未対応環境は無視
          }
        }
      }
    },
    onExitXr: () => {
      orbit.enabled = true;
      if (!exhibitionMode) {
        hud.classList.remove("hidden");
      }
      resetView();
    },
  });

  // --- 7. パフォーマンスプリセット切替 ---
  function applyPreset(preset: PerfPreset): void {
    currentPreset = preset;
    spark.maxStdDev = preset.maxStdDev;
    spark.minAlpha = preset.minAlpha;
    spark.maxPixelRadius = preset.maxPixelRadius;
    spark.clipXY = preset.clipXY;
    spark.minSortIntervalMs = preset.minSortIntervalMs;
    spark.lodSplatScale = preset.lodSplatScale;
    spark.lodRenderScale = preset.lodRenderScale;
    spark.coneFov0 = preset.coneFov0;
    spark.coneFov = preset.coneFov;
    spark.coneFoveate = preset.coneFoveate;
    spark.behindFoveate = preset.behindFoveate;

    if (!renderer.xr.isPresenting) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.desktopMaxDpr));
      renderer.xr.setFramebufferScaleFactor(preset.frameBufferScaleFactor);
      renderer.xr.setFoveation(preset.fixedFoveation);
    }
    perfMonitor.setXrSummary(preset.frameBufferScaleFactor, preset.fixedFoveation);
  }

  // --- 8. 3DGS アセットのロード & GPU メモリ解放 ---
  async function loadExhibit(exhibit: ExhibitConfig): Promise<void> {
    const token = ++loadToken;
    currentExhibit = exhibit;
    xrControls.setBounds(
      new THREE.Vector3(...exhibit.desktopTarget),
      exhibitionMode ? exhibit.boundsRadius : 0
    );

    loadingEl.classList.remove("hidden");
    loadingText.textContent = `${exhibit.name} を読み込み中...`;
    loadingFill.style.width = "10%";

    // VRAM 逼迫を防ぐため既存メッシュを確実に破棄
    if (currentSplat) {
      scene.remove(currentSplat);
      currentSplat.dispose();
      currentSplat = null;
    }

    const mesh = new SplatMesh({
      url: exhibit.url,
      lodAbove: exhibit.lodAbove,
      onProgress: (ev) => {
        if (token !== loadToken) return;
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(95, Math.round((ev.loaded / ev.total) * 100));
          loadingFill.style.width = `${pct}%`;
        }
      },
    });
    mesh.position.set(...exhibit.position);
    mesh.rotation.set(...exhibit.rotation);
    mesh.scale.setScalar(exhibit.scale);
    scene.add(mesh);
    currentSplat = mesh;
    resetView();

    try {
      await mesh.initialized;
      if (token !== loadToken) {
        scene.remove(mesh);
        mesh.dispose();
        return;
      }
      loadingFill.style.width = "100%";
      loadingEl.classList.add("hidden");
    } catch (err) {
      if (token !== loadToken) return;
      loadingText.textContent = `読み込みエラー: ${err instanceof Error ? err.message : String(err)}`;
      console.error("Failed to load SplatMesh:", err);
    }
  }

  // --- 9. UI & キーボード操作 ---
  for (const ev of ["pointerdown", "pointermove", "wheel", "touchstart"]) {
    hud.addEventListener(ev, (e) => e.stopPropagation());
  }

  selExhibit.addEventListener("change", () => {
    const found = exhibits.find((e) => e.id === selExhibit.value);
    if (found) void loadExhibit(found);
  });

  selPreset.addEventListener("change", () => {
    const next = PERF_PRESETS[selPreset.value as PerfPresetId];
    if (next) applyPreset(next);
  });

  btnReset.addEventListener("click", resetView);
  btnToggleHud.addEventListener("click", () => {
    hud.classList.toggle("hidden");
  });

  const keys = new Set<string>();
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyH" && !e.repeat && !renderer.xr.isPresenting) {
      hud.classList.toggle("hidden");
      return;
    }
    if (e.code === "KeyR" && !e.repeat) {
      resetView();
      return;
    }
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));

  window.addEventListener("resize", () => {
    if (renderer.xr.isPresenting) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // 事前確保ベクトル（デスクトップ WASD 用）
  const kbForward = new THREE.Vector3();
  const kbRight = new THREE.Vector3();
  const kbMove = new THREE.Vector3();
  let lastTime = performance.now();

  // --- 10. メインレンダーループ ---
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - lastTime) * 0.001, 0.05);
    lastTime = now;

    if (renderer.xr.isPresenting) {
      xrControls.update(renderer, dt);
    } else {
      if (keys.size > 0) {
        const speed = (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 3.0 : 1.1) * dt;
        camera.getWorldDirection(kbForward);
        kbRight.crossVectors(kbForward, camera.up).normalize();
        kbMove.set(0, 0, 0);
        if (keys.has("KeyW")) kbMove.addScaledVector(kbForward, speed);
        if (keys.has("KeyS")) kbMove.addScaledVector(kbForward, -speed);
        if (keys.has("KeyD")) kbMove.addScaledVector(kbRight, speed);
        if (keys.has("KeyA")) kbMove.addScaledVector(kbRight, -speed);
        if (keys.has("KeyE")) kbMove.y += speed;
        if (keys.has("KeyQ")) kbMove.y -= speed;
        if (kbMove.lengthSq() > 0) {
          camera.position.add(kbMove);
          orbit.target.add(kbMove);
        }
      }
      orbit.update();
    }

    renderer.render(scene, camera);
    perfMonitor.tick(renderer, spark);
  });

  // 初回アセットロード開始
  await loadExhibit(currentExhibit);
  // SparkXr 参照をデバッグ用に公開（DEV 時のみ）
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__SPARK_DEBUG__ = {
      renderer,
      scene,
      camera,
      cameraRig,
      spark,
      sparkXr,
    };
  }
}

void bootstrap();
