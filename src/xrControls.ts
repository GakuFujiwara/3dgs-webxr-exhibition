import * as THREE from "three";

export interface XrControlsOptions {
  /** 通常移動速度 (m/s) */
  moveSpeed: number;
  /** トリガー押し込み時の高速移動倍率 */
  sprintMultiplier: number;
  /** スナップターン角度 (rad) */
  snapAngleRad: number;
  /** 滑らか回転を使うか（デフォルトは VR 酔い防止のためスナップターン） */
  smoothTurn: boolean;
  /** 滑らか回転速度 (rad/s) */
  smoothTurnSpeed: number;
  /** 垂直高さ微調整を許可するか（展示モードでは false 推奨） */
  allowVerticalAdjust: boolean;
  /** 移動境界の中心と最大半径（0 以下で無制限） */
  boundsCenter: THREE.Vector3;
  boundsRadius: number;
  /** リセットボタン押下時のコールバック */
  onReset: () => void;
  /** パフォーマンス数値表示のトグルコールバック (A / X ボタン) */
  onTogglePerf?: () => void;
}

const STICK_DEADZONE = 0.18;
const SNAP_TRIGGER = 0.65;
const SNAP_RELEASE = 0.3;

/**
 * Meta Quest 3 向けゼロアロケーション WebXR コントローラー操作
 * - 左スティック: 頭向き基準の水平移動（左トリガーで加速）
 * - 右スティック左右: スナップターン（VR 酔い低減）
 * - 右スティック上下: 高さ微調整（展示調整用）
 * - B / Y ボタン: 視点リセット
 */
export class XrExhibitionControls {
  private readonly rig: THREE.Group;
  private readonly camera: THREE.Camera;
  private readonly opts: XrControlsOptions;

  // GC スパイクを防ぐための事前確保オブジェクト
  private readonly headWorldQuat = new THREE.Quaternion();
  private readonly headEuler = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly yawQuat = new THREE.Quaternion();
  private readonly moveVec = new THREE.Vector3();
  private readonly pivotLocal = new THREE.Vector3();
  private readonly turnQuat = new THREE.Quaternion();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  private snapReady = true;
  private resetLatch = false;
  private perfLatch = false;

  constructor(rig: THREE.Group, camera: THREE.Camera, opts: XrControlsOptions) {
    this.rig = rig;
    this.camera = camera;
    this.opts = opts;
  }

  setBounds(center: THREE.Vector3, radius: number): void {
    this.opts.boundsCenter.copy(center);
    this.opts.boundsRadius = radius;
  }

  update(renderer: THREE.WebGLRenderer, dt: number): void {
    const session = renderer.xr.getSession();
    if (!session) return;

    let leftPad: Gamepad | undefined;
    let rightPad: Gamepad | undefined;

    for (const source of session.inputSources) {
      if (!source.gamepad) continue;
      if (source.handedness === "left") leftPad = source.gamepad;
      else if (source.handedness === "right") rightPad = source.gamepad;
    }

    if (!leftPad && !rightPad) return;

    // A (右 button[4]) または X (左 button[4]) で VR 内パフォーマンス数値の ON/OFF
    if (this.opts.onTogglePerf) {
      const perfPressed = Boolean(rightPad?.buttons[4]?.pressed || leftPad?.buttons[4]?.pressed);
      if (perfPressed && !this.perfLatch) {
        this.perfLatch = true;
        this.opts.onTogglePerf();
      } else if (!perfPressed) {
        this.perfLatch = false;
      }
    }

    // B (右 button[5]) または Y (左 button[5]) で初期視点へリセット
    const resetPressed = Boolean(rightPad?.buttons[5]?.pressed || leftPad?.buttons[5]?.pressed);
    if (resetPressed && !this.resetLatch) {
      this.resetLatch = true;
      this.opts.onReset();
      return;
    } else if (!resetPressed) {
      this.resetLatch = false;
    }

    // 1. 左スティック: 水平移動（頭のヨー角のみ反映）
    if (leftPad && leftPad.axes.length >= 4) {
      const ax = applyDeadzone(leftPad.axes[2]);
      const ay = applyDeadzone(leftPad.axes[3]);
      if (ax !== 0 || ay !== 0) {
        this.camera.getWorldQuaternion(this.headWorldQuat);
        this.headEuler.setFromQuaternion(this.headWorldQuat, "YXZ");
        this.yawQuat.setFromAxisAngle(this.upAxis, this.headEuler.y);

        const sprint = leftPad.buttons[0]?.value > 0.5 ? this.opts.sprintMultiplier : 1.0;
        const dist = this.opts.moveSpeed * sprint * dt;
        this.moveVec.set(ax, 0, ay).applyQuaternion(this.yawQuat).multiplyScalar(dist);
        this.rig.position.add(this.moveVec);
      }
    }

    // 2. 右スティック: スナップターン / 滑らか回転 + 高さ微調整
    if (rightPad && rightPad.axes.length >= 4) {
      const rx = rightPad.axes[2];
      const ry = applyDeadzone(rightPad.axes[3]);

      if (this.opts.smoothTurn) {
        const turnInput = applyDeadzone(rx);
        if (turnInput !== 0) {
          this.rotateRigAroundHead(-turnInput * this.opts.smoothTurnSpeed * dt);
        }
      } else {
        if (this.snapReady && Math.abs(rx) > SNAP_TRIGGER) {
          this.snapReady = false;
          const dir = rx > 0 ? -1 : 1;
          this.rotateRigAroundHead(dir * this.opts.snapAngleRad);
        } else if (!this.snapReady && Math.abs(rx) < SNAP_RELEASE) {
          this.snapReady = true;
        }
      }

      if (this.opts.allowVerticalAdjust && ry !== 0) {
        this.rig.position.y -= ry * this.opts.moveSpeed * 0.7 * dt;
      }
    }

    // 3. 展示エリア安全クランプ
    if (this.opts.boundsRadius > 0) {
      const dx = this.rig.position.x - this.opts.boundsCenter.x;
      const dz = this.rig.position.z - this.opts.boundsCenter.z;
      const distSq = dx * dx + dz * dz;
      const maxR = this.opts.boundsRadius;
      if (distSq > maxR * maxR) {
        const scale = maxR / Math.sqrt(distSq);
        this.rig.position.x = this.opts.boundsCenter.x + dx * scale;
        this.rig.position.z = this.opts.boundsCenter.z + dz * scale;
      }
    }
  }

  private rotateRigAroundHead(yawDelta: number): void {
    this.camera.getWorldPosition(this.pivotLocal);
    this.turnQuat.setFromAxisAngle(this.upAxis, yawDelta);
    this.rig.position.sub(this.pivotLocal);
    this.rig.position.applyQuaternion(this.turnQuat);
    this.rig.position.add(this.pivotLocal);
    this.rig.quaternion.premultiply(this.turnQuat);
  }
}

function applyDeadzone(value: number): number {
  const abs = Math.abs(value);
  if (abs < STICK_DEADZONE) return 0;
  return Math.sign(value) * ((abs - STICK_DEADZONE) / (1 - STICK_DEADZONE));
}
