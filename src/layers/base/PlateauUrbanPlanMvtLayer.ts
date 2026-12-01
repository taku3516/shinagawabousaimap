import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import {
  PlateauMvtImageryProvider,
  type MvtStyleFn,
} from '../../core/mvtImageryProvider';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

type MvtDatasetKey =
  | 'firePrevention'
  | 'useDistrict'
  | 'heightControl'
  | 'landUse'
  | 'zone'
  | 'roadLod1'
  | 'roadLod2'
  | 'landslide'
  | 'waterLod0';

const MVT_CONFIG: Record<
  MvtDatasetKey,
  { label: string; url: string; styleFn: MvtStyleFn }
> = {
  firePrevention: {
    label: '防火地域・準防火地域（LOD1）',
    url: DATA_SOURCES.plateau.mvtFirePrevention,
    styleFn: (props) => {
      const text = JSON.stringify(props);
      if (text.includes('準防火')) {
        return { fill: 'rgba(249, 115, 22, 0.55)', stroke: '#ea580c', lineWidth: 1 };
      }
      return { fill: 'rgba(220, 38, 38, 0.6)', stroke: '#b91c1c', lineWidth: 1.2 };
    },
  },
  useDistrict: {
    label: '用途地域（LOD1）',
    url: DATA_SOURCES.plateau.mvtUseDistrict,
    styleFn: (props) => {
      const text = JSON.stringify(props);
      if (text.includes('商業')) return { fill: 'rgba(244, 63, 94, 0.5)', stroke: '#be123c' };
      if (text.includes('工業')) return { fill: 'rgba(139, 92, 246, 0.5)', stroke: '#6d28d9' };
      if (text.includes('住居')) return { fill: 'rgba(34, 197, 94, 0.45)', stroke: '#15803d' };
      return { fill: 'rgba(56, 189, 248, 0.45)', stroke: '#0369a1' };
    },
  },
  heightControl: {
    label: '高度地区（LOD1）',
    url: DATA_SOURCES.plateau.mvtHeightControl,
    styleFn: () => ({
      fill: 'rgba(168, 85, 247, 0.42)',
      stroke: '#9333ea',
      lineWidth: 1,
    }),
  },
  landUse: {
    label: '土地利用モデル',
    url: DATA_SOURCES.plateau.mvtLandUse,
    styleFn: (props) => {
      const text = JSON.stringify(props);
      if (text.includes('水') || text.includes('河川')) {
        return { fill: 'rgba(14, 165, 233, 0.5)', stroke: '#0284c7' };
      }
      if (text.includes('公園') || text.includes('緑')) {
        return { fill: 'rgba(34, 197, 94, 0.5)', stroke: '#16a34a' };
      }
      if (text.includes('住宅')) {
        return { fill: 'rgba(250, 204, 21, 0.45)', stroke: '#ca8a04' };
      }
      return { fill: 'rgba(148, 163, 184, 0.45)', stroke: '#64748b' };
    },
  },
  zone: {
    label: '区域モデル（都市計画区域等）',
    url: DATA_SOURCES.plateau.mvtZone,
    styleFn: () => ({
      fill: 'rgba(45, 212, 191, 0.35)',
      stroke: '#0d9488',
      lineWidth: 1.5,
    }),
  },
  roadLod1: {
    label: '交通（道路）モデル（LOD1）',
    url: DATA_SOURCES.plateau.mvtRoadLod1,
    styleFn: () => ({
      fill: 'rgba(248, 250, 252, 0.55)',
      stroke: '#94a3b8',
      lineWidth: 1,
    }),
  },
  roadLod2: {
    label: '交通（道路）モデル（LOD2）',
    url: DATA_SOURCES.plateau.mvtRoadLod2,
    styleFn: () => ({
      fill: 'rgba(251, 191, 36, 0.45)',
      stroke: '#d97706',
      lineWidth: 1,
    }),
  },
  landslide: {
    label: '土砂災害警戒区域モデル（PLATEAU MVT）',
    url: DATA_SOURCES.plateau.mvtLandslide,
    styleFn: () => ({
      fill: 'rgba(234, 179, 8, 0.65)',
      stroke: '#dc2626',
      lineWidth: 1.5,
    }),
  },
  waterLod0: {
    label: '水部モデル（LOD0）',
    url: DATA_SOURCES.plateau.mvtWaterLod0,
    styleFn: () => ({
      fill: 'rgba(56, 189, 248, 0.6)',
      stroke: '#0284c7',
      lineWidth: 1.2,
    }),
  },
};

/**
 * PLATEAU 2025年度版 都市計画・土地利用・道路・区域・土砂災害 MVTレイヤー
 */
export class PlateauUrbanPlanMvtLayer implements DisasterLayer {
  readonly id = 'plateau-urban-mvt';
  readonly name = 'PLATEAU 都市計画・土地利用（MVT全9種）';
  readonly category = 'base' as const;
  readonly description =
    'PLATEAU 2025年度版の防火地域・準防火地域、用途地域、高度地区、土地利用、区域、道路（LOD1/LOD2）、土砂災害、水部（LOD0）のMVTベクタータイルを切り替えて表示できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '国土交通省 Project PLATEAU（2025年度版 品川区 都市計画・土地利用・道路・区域MVT）',
    sourceUrl: 'https://www.geospatial.jp/ckan/dataset/plateau-13109-shinagawa-ku-2025',
    dataNote:
      'PLATEAU公式CDN配信のMVTタイルをクライアント上でリアルタイム描画しています（CC BY 4.0）。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'dataset',
      label: '表示するPLATEAU MVTデータ',
      options: (Object.keys(MVT_CONFIG) as MvtDatasetKey[]).map((key) => ({
        label: MVT_CONFIG[key].label,
        value: key,
      })),
      defaultValue: 'firePrevention',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.15,
      max: 0.95,
      step: 0.05,
      defaultValue: 0.72,
    },
  ];

  readonly legend = [
    { label: '防火地域 / 商業系（赤系）', color: '#dc2626' },
    { label: '準防火地域 / 道路LOD2（オレンジ系）', color: '#f97316' },
    { label: '住居系 / 公園・緑地（緑系）', color: '#22c55e' },
    { label: '工業系 / 高度地区（紫系）', color: '#8b5cf6' },
  ];

  private imageryLayer: Cesium.ImageryLayer | null = null;
  private currentKey: MvtDatasetKey = 'firePrevention';

  async init(viewer: Cesium.Viewer): Promise<void> {
    this.mountDataset(viewer, this.currentKey, 0.72);
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const dataset = (params.dataset as MvtDatasetKey) || 'firePrevention';
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.72;

    if (dataset !== this.currentKey) {
      this.currentKey = dataset;
      this.mountDataset(viewer, dataset, opacity);
      return;
    }

    if (this.imageryLayer) {
      this.imageryLayer.alpha = opacity;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.imageryLayer && !viewer.isDestroyed()) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
    }
    this.imageryLayer = null;
  }

  private mountDataset(
    viewer: Cesium.Viewer,
    key: MvtDatasetKey,
    opacity: number
  ): void {
    if (viewer.isDestroyed()) return;
    if (this.imageryLayer) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
      this.imageryLayer = null;
    }

    const cfg = MVT_CONFIG[key];
    const provider = new PlateauMvtImageryProvider({
      urlTemplate: cfg.url,
      credit: `Project PLATEAU ${cfg.label}`,
      styleFn: cfg.styleFn,
      minimumLevel: 11,
      maximumLevel: 16,
    });

    this.imageryLayer = viewer.imageryLayers.addImageryProvider(
      provider as unknown as Cesium.ImageryProvider
    );
    this.imageryLayer.alpha = opacity;
  }
}
