# 彎道動力學實驗室

汽車水平彎道行駛的最大安全速度互動模擬。使用 React、Three.js、Recharts 與 KaTeX；物理計算集中在 `src/physics.js`，3D 場景獨立於介面元件。

桌機可在 3D 場景按住拖曳來旋轉視角，並用滾輪縮放；手機支援單指旋轉、雙指縮放，固定在畫面底部的控制列可快速調整車速或開啟完整參數面板。

## 給老師的展示

- [開啟互動模擬網站](https://agou1020.github.io/curve-dynamics-lab/)
- [下載七頁專題簡報](https://agou1020.github.io/curve-dynamics-lab/presentation/curve-dynamics-presentation.pptx)

## 在電腦上啟動

需要 Node.js 20 或更新版本。安裝依賴並啟動：

```powershell
npm install
npm run dev
```

若使用 pnpm，執行 `pnpm install`、`pnpm dev`。建立正式版可執行 `npm run build`，並以 `npm run preview` 預覽。

## 發布方式

推送到 `main` 分支後，`.github/workflows/deploy.yml` 會自動建置並發布到 GitHub Pages。儲存庫的 **Settings → Pages → Build and deployment → Source** 需選擇 **GitHub Actions**。

## 物理模型

水平、無傾角彎道上，正向力平衡重力，靜摩擦力提供向心力：

```text
N = mg
fₛ = mv²/r
fₛ,max = μₛN = μₛmg
vmax = √(μₛgr)
```

安全判斷依照 `v²/r ≤ μₛg`。超限時，動畫依 `a_out = v²/r − μₛg` 積分車輛徑向外滑；低於上限時車輛沿彎道行駛。質量在上限公式中消去，但仍反映在所需向心力和最大靜摩擦力上。

## 課本基準例題

`m = 1000 kg`、`μₛ = 0.10`、`r = 60 m`、`g = 9.81 m/s²`，最大安全速度約為 `7.67 m/s = 27.6 km/h`。3D 車輛和道路為示意模型，儀表與外滑加速度使用同一組物理參數即時更新。
