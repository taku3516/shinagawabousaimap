# 品川区 3D防災マップ（Shinagawa 3D Hazard & Disaster Platform）

東京都品川区の公式オープンデータ（国土交通省 Project PLATEAU 2025年度版・国土地理院 重ねるハザードマップ）を活用し、水害・地震・土砂災害・避難所を3Dで立体可視化するWebアプリケーションです。

Cesium Ionトークンなどの**APIキー不要**でローカル起動後すぐに3D表示されます。

---

## 主な機能・搭載レイヤー

| カテゴリ | レイヤー名 | データソース |
| --- | --- | --- |
| **水害** | 洪水浸水想定区域（3D + タイル） | PLATEAU 2025年版（城南地区L2 / 目黒川・立会川L2・L1 / 多摩川L2）+ 国土地理院 |
| **水害** | 高潮浸水想定区域（令和6年改定・3D） | PLATEAU 2025年版 東京都高潮3D Tiles + 国土地理院 |
| **水害** | 3D 水位上昇シミュレーター | インタラクティブ3D水面（0.5m〜10.0mリアルタイム調整） |
| **地震** | 緊急輸送道路ネットワーク | PLATEAU 2025年版 品川区緊急輸送道路 GeoJSON（54路線） |
| **地震** | 地震時 地域危険度参考ゾーン（3D） | 東京都地域危険度測定調査 参考ゾーニング3Dモデル |
| **土砂災害** | 土砂災害警戒区域（急傾斜地等） | 国土地理院 重ねるハザードマップ（急傾斜地崩壊・土石流・地すべり） |
| **避難所** | 品川区 避難所・広域避難場所（131施設） | PLATEAU 品川区避難施設 GeoJSON（種別フィルタ・3Dピン・属性表示） |
| **都市モデル** | 品川区 3D建築物モデル（PLATEAU） | PLATEAU 2025年版 3D Tiles（LOD1 / LOD2 切替・高さ別色分け） |
| **都市モデル** | 品川区 行政界ライン | PLATEAU 2025年版 品川区行政界 GeoJSON |

---

## 起動方法

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:5173` を開きます。

本番ビルド確認：

```bash
npm run build
npm run preview
```

---

## 保守・拡張ガイド（Layer Interface Pattern）

本アプリは **疎結合なプラグイン方式** で設計されており、UI側（React）を変更せずに災害レイヤーを追加・削除・差し替えできます。

### 1. 新しい災害レイヤーを追加する（例：液状化マップ）

1. `src/layers/<category>/LiquefactionLayer.ts` を作成し、`DisasterLayer` インターフェースを実装します。

```typescript
import * as Cesium from 'cesium';
import type { DisasterLayer } from '../../core/types';

export class LiquefactionLayer implements DisasterLayer {
  readonly id = 'liquefaction-risk';
  readonly name = '液状化予測マップ';
  readonly category = 'earthquake' as const;
  readonly description = '地震時の液状化発生予測エリアを表示します。';
  readonly enabledDefault = false;

  // ここに定義するだけでサイドバーにスライダー等が自動生成されます
  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.1,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.7,
    },
  ];

  private imageryLayer: Cesium.ImageryLayer | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const provider = new Cesium.UrlTemplateImageryProvider({
      url: 'https://example.com/liquefaction/{z}/{x}/{y}.png',
    });
    this.imageryLayer = viewer.imageryLayers.addImageryProvider(provider);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    if (this.imageryLayer && typeof params.opacity === 'number') {
      this.imageryLayer.alpha = params.opacity;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.imageryLayer && !viewer.isDestroyed()) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
    }
    this.imageryLayer = null;
  }
}
```

2. `src/layers/index.ts` の `createDefaultLayers()` 配列に `new LiquefactionLayer()` を1行追加します。

これだけでサイドバーの一覧表示・検索・カテゴリフィルタ・ON/OFF切替・動的コントロール生成・クリーンアップがすべて自動連動します。

### 2. 既存レイヤーを削除・非表示にする
- **アプリから完全に外す**: `src/layers/index.ts` から該当の `new XxxLayer()` 行を削除またはコメントアウトします。
- **初期表示だけオフにする**: 該当レイヤーファイルの `enabledDefault = false` に変更します。

### 3. データソースURLを差し替える
- `src/config/dataSources.ts` に全オープンデータURLが集約されています。年度更新や独自GeoJSONへの差し替えはこのファイルのみ編集してください。

### 4. 視点プリセット・ベースマップをカスタマイズする
- `src/config/appConfig.ts` の `CAMERA_PRESETS` / `BASE_MAP_OPTIONS` / `OFFICIAL_REFERENCES` を編集します。

---

## 参照情報・データ出典

- [品川区防災マップ](https://bosai.city.shinagawa.tokyo.jp/hinan/bousai_map.html)
- [品川区水害ハザードマップ（浸水・高潮）](https://www.city.shinagawa.tokyo.jp/bosai/bosai/1009491/1003346/1003349.html)
- [東京都住まいとハザードマップ（品川区）](https://www.juutakuseisaku.metro.tokyo.lg.jp/tokyosumaito/hazardmap/sinagawa)
- [品川区防災ポータル](https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html)
- 国土交通省 Project PLATEAU（CC BY 4.0）
- 国土地理院 地理院タイル・ハザードマップポータルサイト
