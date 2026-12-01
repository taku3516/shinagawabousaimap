import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type LodMode = 'lod1' | 'lod2_notex' | 'lod2';
type ColorMode =
  | 'default'
  | 'height'
  | 'white'
  | 'flood_risk'
  | 'hightide_risk';

/**
 * 品川区 3D建築物モデル（PLATEAU 2025年度版）
 * LOD1 / LOD2（テクスチャあり・なし）の動的切り替え、高さ別カラーリング、透過度調整に対応
 */
export class PlateauBuildingLayer implements DisasterLayer {
  readonly id = 'plateau-buildings';
  readonly name = '品川区 3D建築物モデル（PLATEAU）';
  readonly category = 'base' as const;
  readonly description =
    '国土交通省 Project PLATEAU の2025年度版 品川区建築物3Dモデル。建物クリックで属性を確認できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '国土交通省 Project PLATEAU（2025年度版 品川区建築物モデル）',
    sourceUrl: 'https://www.mlit.go.jp/plateau/',
    dataNote: 'PLATEAU公式配信3D Tiles（CC BY 4.0）をリアルタイム読込しています。',
  };
  readonly attribution = '国土交通省 Project PLATEAU（CC BY 4.0）';
  readonly enabledDefault = true;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'lod',
      label: 'モデル詳細度 (LOD)',
      options: [
        { label: 'LOD1（軽量・高速）', value: 'lod1' },
        { label: 'LOD2（屋根形状・テクスチャなし）', value: 'lod2_notex' },
        { label: 'LOD2（屋根形状・テクスチャあり）', value: 'lod2' },
      ],
      defaultValue: 'lod1',
    },
    {
      type: 'select' as const,
      key: 'colorMode',
      label: 'カラーリング',
      options: [
        { label: '高さ別ヒートマップ', value: 'height' },
        { label: '洪水浸水ランク別（PLATEAU公式属性・L2）', value: 'flood_risk' },
        { label: '高潮浸水ランク別（PLATEAU公式属性・令和6年版）', value: 'hightide_risk' },
        { label: 'シンプルホワイト', value: 'white' },
        { label: 'オリジナル（テクスチャ優先）', value: 'default' },
      ],
      defaultValue: 'height',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.2,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.92,
    },
  ];

  readonly legend = [
    { label: '超高層（60m以上）', color: '#f43f5e' },
    { label: '中高層（25m〜60m）', color: '#f59e0b' },
    { label: '中層（12m〜25m）', color: '#38bdf8' },
    { label: '低層（12m未満）', color: '#cbd5e1' },
  ];

  private tileset: Cesium.Cesium3DTileset | null = null;
  private currentLod: LodMode = 'lod1';
  private loadingToken = 0;

  async init(viewer: Cesium.Viewer): Promise<void> {
    await this.loadTileset(viewer, this.currentLod);
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const lod = (params.lod as LodMode) || 'lod1';
    const colorMode = (params.colorMode as ColorMode) || 'height';
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.92;

    if (lod !== this.currentLod) {
      this.currentLod = lod;
      void this.loadTileset(viewer, lod).then(() => {
        this.applyStyle(colorMode, opacity);
      });
      return;
    }

    this.applyStyle(colorMode, opacity);
  }

  destroy(viewer: Cesium.Viewer): void {
    this.loadingToken++;
    if (this.tileset && !viewer.isDestroyed()) {
      viewer.scene.primitives.remove(this.tileset);
    }
    this.tileset = null;
  }

  private async loadTileset(viewer: Cesium.Viewer, lod: LodMode): Promise<void> {
    const token = ++this.loadingToken;
    const urlMap: Record<LodMode, string> = {
      lod1: DATA_SOURCES.plateau.buildingsLod1,
      lod2_notex: DATA_SOURCES.plateau.buildingsLod2NoTexture,
      lod2: DATA_SOURCES.plateau.buildingsLod2,
    };

    const nextTileset = await Cesium.Cesium3DTileset.fromUrl(urlMap[lod], {
      maximumScreenSpaceError: lod === 'lod1' ? 16 : 8,
    });

    if (token !== this.loadingToken || viewer.isDestroyed()) {
      nextTileset.destroy();
      return;
    }

    if (this.tileset) {
      viewer.scene.primitives.remove(this.tileset);
    }
    this.tileset = nextTileset;
    viewer.scene.primitives.add(this.tileset);
  }

  private applyStyle(colorMode: ColorMode, opacity: number): void {
    if (!this.tileset) return;

    if (colorMode === 'default') {
      this.tileset.style = new Cesium.Cesium3DTileStyle({
        color: `color('white', ${opacity})`,
      });
      return;
    }

    if (colorMode === 'white') {
      this.tileset.style = new Cesium.Cesium3DTileStyle({
        color: `color('#e2e8f0', ${opacity})`,
      });
      return;
    }

    // PLATEAU公式マニュアル（図2-5）準拠：建築物1棟ごとの洪水浸水ランク別3D着色
    if (colorMode === 'flood_risk') {
      const kJonan =
        '城南地区河川流域（都道府県管理区間）_L2（想定最大規模）_浸水ランクコード';
      const kMeguro =
        '古川水系渋谷川・古川・目黒川水系目黒川・呑川水系呑川・立会川水系立会川・内川水系内川（都道府県管理区間）_L2（想定最大規模）_浸水ランクコード';
      const kTamagawa =
        '多摩川水系多摩川・浅川・大栗川（国管理区間）_L2（想定最大規模）_浸水ランクコード';
      const numExpr = (k: string) =>
        `(\${['${k}']} !== undefined && \${['${k}']} !== null && \${['${k}']} !== '') ? Number(\${['${k}']}) : 0`;

      this.tileset.style = new Cesium.Cesium3DTileStyle({
        defines: {
          r1: numExpr(kJonan),
          r2: numExpr(kMeguro),
          r3: numExpr(kTamagawa),
        },
        color: {
          conditions: [
            ['max(max(${r1}, ${r2}), ${r3}) >= 4', `color('#dc2626', ${opacity})`], // 5.0m以上（3階浸水相当）
            ['max(max(${r1}, ${r2}), ${r3}) >= 3', `color('#f97316', ${opacity})`], // 3.0m〜5.0m（2階浸水相当）
            ['max(max(${r1}, ${r2}), ${r3}) >= 2', `color('#facc15', ${opacity})`], // 0.5m〜3.0m（1階床上浸水）
            ['max(max(${r1}, ${r2}), ${r3}) >= 1', `color('#fef08a', ${opacity})`], // 0.5m未満（床下浸水）
            ['true', `color('#e2e8f0', ${opacity})`], // 浸水なし（安全な垂直避難先候補）
          ],
        },
      });
      return;
    }

    // PLATEAU公式マニュアル（図2-5）準拠：建築物1棟ごとの高潮浸水ランク別3D着色
    if (colorMode === 'hightide_risk') {
      const kHtd =
        '高潮浸水想定_東京都高潮浸水想定区域図（令和6年12月19日）_浸水ランクコード';

      this.tileset.style = new Cesium.Cesium3DTileStyle({
        defines: {
          rh: `(\${['${kHtd}']} !== undefined && \${['${kHtd}']} !== null && \${['${kHtd}']} !== '') ? Number(\${['${kHtd}']}) : 0`,
        },
        color: {
          conditions: [
            ['${rh} >= 4', `color('#9333ea', ${opacity})`], // 5.0m以上
            ['${rh} >= 3', `color('#ec4899', ${opacity})`], // 3.0m〜5.0m
            ['${rh} >= 2', `color('#fb7185', ${opacity})`], // 1.0m〜3.0m
            ['${rh} >= 1', `color('#fde047', ${opacity})`], // 1.0m未満
            ['true', `color('#e2e8f0', ${opacity})`], // 浸水なし
          ],
        },
      });
      return;
    }

    // 高さ別カラーリング（PLATEAUのプロパティ名差異・未定義値に対して安全にフォールバック）
    this.tileset.style = new Cesium.Cesium3DTileStyle({
      defines: {
        h: '(${計測高さ} !== undefined && ${計測高さ} !== null) ? Number(${計測高さ}) : ((${measuredHeight} !== undefined && ${measuredHeight} !== null) ? Number(${measuredHeight}) : ((${高さ} !== undefined && ${高さ} !== null) ? Number(${高さ}) : 0))',
      },
      color: {
        conditions: [
          ['${h} >= 60', `color('#f43f5e', ${opacity})`],
          ['${h} >= 25', `color('#f59e0b', ${opacity})`],
          ['${h} >= 12', `color('#38bdf8', ${opacity})`],
          ['true', `color('#cbd5e1', ${opacity})`],
        ],
      },
    });
  }
}
