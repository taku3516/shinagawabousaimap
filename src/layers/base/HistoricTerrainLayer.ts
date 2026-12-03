import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';
import { SHINAGAWA_TILE_BOUNDS } from '../../core/viewerFactory';

type HistoricMode =
  | 'lcmfc2'
  | 'swale'
  | 'lcm25k'
  | 'ortUSA10'
  | 'ortOld10'
  | 'gazo1';

const HISTORIC_TILE_META: Record<
  HistoricMode,
  { url: string; maxLevel: number; minLevel: number; credit: string }
> = {
  lcmfc2: {
    url: DATA_SOURCES.gsiHistoric.lcmfc2,
    minLevel: 11,
    maxLevel: 16,
    credit: '国土地理院 治水地形分類図（更新版）',
  },
  swale: {
    url: DATA_SOURCES.gsiHistoric.swale,
    minLevel: 10,
    maxLevel: 16,
    credit: '国土地理院 明治期の低湿地',
  },
  lcm25k: {
    url: DATA_SOURCES.gsiHistoric.lcm25k,
    minLevel: 10,
    maxLevel: 16,
    credit: '国土地理院 数値地図25000（土地条件図）',
  },
  ortUSA10: {
    url: DATA_SOURCES.gsiHistoric.ortUSA10,
    minLevel: 10,
    maxLevel: 17,
    credit: '国土地理院 空中写真（1945〜1950年・戦後直後）',
  },
  ortOld10: {
    url: DATA_SOURCES.gsiHistoric.ortOld10,
    minLevel: 10,
    maxLevel: 17,
    credit: '国土地理院 空中写真（1961〜1964年・高度成長期）',
  },
  gazo1: {
    url: DATA_SOURCES.gsiHistoric.gazo1,
    minLevel: 10,
    maxLevel: 17,
    credit: '国土地理院 カラー空中写真（1974〜1978年）',
  },
};

/**
 * 国土地理院 治水地形分類図・明治期の低湿地・年代別古写真（6種切替）レイヤー
 * 「なぜ目黒川・立会川・東品川・八潮・勝島が浸水・液状化しやすいのか」を
 * 昔の川・低湿地・埋立前の海岸線と3D建築物を重ねて立体理解できます。
 */
export class HistoricTerrainLayer implements DisasterLayer {
  readonly id = 'gsi-historic-terrain';
  readonly name = '治水地形分類図・明治期の低湿地・古写真（6種）';
  readonly category = 'base' as const;
  readonly description =
    '国土地理院の治水地形分類図・明治期の低湿地・土地条件図・1945〜1978年の航空写真を切替表示。昔の川や埋立前の海と現在の3D建物を重ねて災害リスクの成り立ちを確認できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '国土地理院 地理院タイル（治水地形分類図・明治期の低湿地・年代別空中写真）',
    sourceUrl: 'https://maps.gsi.go.jp/development/ichiran.html',
    dataNote: '国土地理院の公式配信タイルをリアルタイム読込しています。',
  };
  readonly attribution = '国土地理院 地理院タイル';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'mode',
      label: '地形・古写真の種別',
      options: [
        { label: '治水地形分類図（旧河道・自然堤防・盛土）', value: 'lcmfc2' },
        { label: '明治期の低湿地（埋立前・昔の川や沼地）', value: 'swale' },
        { label: '土地条件図（台地・谷底低地・埋立地）', value: 'lcm25k' },
        { label: '1945〜50年 戦後直後航空写真（八潮埋立前）', value: 'ortUSA10' },
        { label: '1961〜64年 高度成長期航空写真（東京五輪前後）', value: 'ortOld10' },
        { label: '1974〜78年 昭和カラー航空写真', value: 'gazo1' },
      ],
      defaultValue: 'swale',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.2,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.78,
    },
  ];

  readonly legend = [
    { label: '明治期の低湿地・旧河道（水が集まりやすく液状化注意）', color: '#0284c7' },
    { label: '人工改変地・埋立地（東品川・勝島・八潮など）', color: '#a855f7' },
    { label: '台地・段丘（荏原・大崎・大井の高台エリア）', color: '#f59e0b' },
  ];

  private imageryLayer: Cesium.ImageryLayer | null = null;
  private currentMode: HistoricMode = 'swale';

  async init(viewer: Cesium.Viewer): Promise<void> {
    this.mountLayer(viewer, this.currentMode, 0.78);
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const mode = (params.mode as HistoricMode) || 'swale';
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.78;

    if (mode !== this.currentMode || !this.imageryLayer) {
      this.currentMode = mode;
      this.mountLayer(viewer, mode, opacity);
      return;
    }

    this.imageryLayer.alpha = opacity;
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.imageryLayer && !viewer.isDestroyed()) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
    }
    this.imageryLayer = null;
  }

  private mountLayer(
    viewer: Cesium.Viewer,
    mode: HistoricMode,
    opacity: number
  ): void {
    if (viewer.isDestroyed()) return;
    if (this.imageryLayer) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
      this.imageryLayer = null;
    }

    const meta = HISTORIC_TILE_META[mode] ?? HISTORIC_TILE_META.swale;
    const provider = new Cesium.UrlTemplateImageryProvider({
      url: meta.url,
      credit: new Cesium.Credit(meta.credit),
      minimumLevel: meta.minLevel,
      maximumLevel: meta.maxLevel,
      rectangle: SHINAGAWA_TILE_BOUNDS,
    });
    provider.errorEvent.addEventListener((err) => {
      err.retry = false;
    });

    const layer = viewer.imageryLayers.addImageryProvider(provider);
    layer.alpha = opacity;
    this.imageryLayer = layer;
  }
}
