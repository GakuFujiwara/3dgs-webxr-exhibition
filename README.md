# 3DGS WebXR 展示ビューワー（Meta Quest 3 パフォーマンス最優先構成）

**Vite + TypeScript + Three.js + SparkJS 2.4 (`@sparkjsdev/spark`)** による、Meta Quest 3 実機展示向けの軽量・高 FPS WebXR 開発環境です。

## パフォーマンス最適化ポイント

- **フレームワークレス構成**: React / R3F などのランタイム負荷を排除し、WebGL2 + SparkJS 2.4 のネイティブ性能を最大限に引き出します。
- **WebGL2 最速設定**: `antialias: false`（3DGS に MSAA は不要かつ Quest 3 のメモリ帯域を圧迫）、`stencil: false`、`alpha: false`（VR 時）、`powerPreference: "high-performance"`。
- **Quest 3 向け XR 設定**:
  - `fixedFoveation: 1.0`（Fixed Foveated Rendering 最大化）
  - `frameBufferScaleFactor: 0.7`（`performance` プリセット） / `0.55`（`ultra` プリセット）
  - `SparkRenderer({ preUpdate: false, sortRadial: true, maxStdDev, minAlpha, maxPixelRadius, clipXY, minSortIntervalMs })`
  - 30 万点超の大規模 3DGS のみ自動で動的 LoD を有効化（`lodAbove: 300_000`）
- **ゼロアロケーション XR 操作**: コントローラー入力処理での毎フレームオブジェクト生成を排除し、GC スパイクを防止。
- **開発エミュレータの完全分離**: Meta 公式 `iwer` は開発時の `?emulate=1` 指定時のみ動的ロードされ、本番ビルド (`dist/`) には一切含まれません。

---

## 開発の始め方

```bash
cd webxr
npm run dev
```

起動するとコンソールに **Quest 3 接続用 HTTPS URL** と **PC エミュレータ URL** が表示されます。

### 1. Meta Quest 3 実機で確認する（Wi-Fi 経由・ケーブルレス）

1. Mac と Quest 3 を同じ Wi-Fi ネットワークに接続
2. `npm run dev` を実行し、表示された `https://<MacのIP>:5173/` を Quest 3 の **Meta Quest Browser** で開く
3. 初回のみ自己署名証明書の警告が出るので **「詳細設定」→「アクセスする（安全ではありません）」** を選択
4. 下部の **「VR 展示に入る」** をクリック

### 2. Meta Quest 3 実機で確認する（USB + ADB・証明書警告なし＆リモートデバッグ）

初回のみ `adb` を導入します：

```bash
brew install --cask android-platform-tools
```

接続手順：

```bash
# ターミナル 1: ポート転送
npm run quest:usb

# ターミナル 2: HTTP 開発サーバー起動
npm run dev:http
```

Quest 3 のブラウザで `http://localhost:5173/` を開きます（`localhost` は WebXR の Secure Context として扱われるため証明書警告が出ません）。Mac の Chrome で `chrome://inspect/#devices` を開くとコンソールログ・GPU 負荷をリモートデバッグできます。

### 3. Mac のブラウザ単体で Quest 3 をエミュレートする

`npm run dev` 起動後、Chrome などで以下を開きます：

```text
https://localhost:5173/?emulate=1
```

Meta 公式 `iwer` が Quest 3 ランタイムをエミュレートし、実機なしでも「VR 展示に入る」ボタンや XR ライフサイクルを検証できます。

---

## URL クエリパラメータ

| パラメータ | 値 | 説明 |
| --- | --- | --- |
| `exhibition` | `1` | 展示モード（HUD 非表示・安全移動境界を有効化・高さ変更をロック） |
| `preset` | `performance` / `ultra` / `balanced` | 性能プリセットを指定 |
| `url` | `/splats/xxx.spz` | 任意の 3DGS ファイルを直接ロード |
| `mode` | `mr` | MR（パススルー）モードで起動（デフォルトは最速の VR モード） |
| `hz` | `72` / `90` | Quest 3 のターゲットリフレッシュレートを要求 |
| `turn` | `smooth` | スナップターン（30°）の代わりに滑らか回転を使用 |
| `emulate` | `1` | 開発時のみ Meta Quest 3 エミュレータ (`iwer`) を有効化 |

例（展示本番用の推奨 URL）：

```text
https://<host>/?exhibition=1&preset=performance&hz=72
```

---

## 新しい 3DGS 作品を追加する

1. Python の `optimize_splat.py` 等で Quest 3 向けに最適化した `.spz` または `.sog` を生成（目安: 20〜30 万点以下、SH0）
2. `webxr/public/splats/` にファイルを配置（またはシンボリックリンク）
3. `src/config.ts` の `EXHIBITS` 配列にエントリを追加

---

## 本番ビルド & GitHub Pages デプロイ

```bash
# 本番ビルドのみ
npm run build

# ビルドして gh-pages ブランチへ再デプロイ
npm run deploy
```

- 公開 URL: https://gakufujiwara.github.io/3dgs-webxr-exhibition/
- 展示モード URL: https://gakufujiwara.github.io/3dgs-webxr-exhibition/?exhibition=1&preset=performance

