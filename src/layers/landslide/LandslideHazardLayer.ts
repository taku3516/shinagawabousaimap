import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import { createGsiImageryProvider } from '../../core/imageryHelper';
import type { DisasterLayer } from '../../core/types';

/**
 * 土砂災害警戒区域レイヤー（国土地理院 ハザードマップポータルサイト オープンデータタイル）
 * 品川区の武蔵野台地縁辺（大崎・池田山・御殿山・島津山・西大井等の崖地）の
 * 急傾斜地崩壊警戒区域・特別警戒区域を表示します。
 */
export class LandslideHazardLayer implements DisasterLayer {
  readonly id = 'landslide-hazard';
  readonly name = '土砂災害警戒区域（急傾斜地等）';
  readonly category = 'landslide' as const;
  readonly description =
    '大崎・御殿山・池田山・西大井などの台地縁辺部における急傾斜地の崩壊（がけ崩れ）・土石流・地すべり警戒区域を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '国土地理院 ハザードマップポータルサイト（土砂災害警戒区域タイル）',
    sourceUrl: 'https://disaportal.gsi.go.jp/hazardmap/copyright/opendata.html',
    dataNote: '国土地理院が公開する急傾斜地崩壊・土石流・地すべり警戒区域の公式ラスタタイルを直接表示しています。',
  };
  readonly attribution = '国土交通省・国土地理院 ハザードマップポータルサイト';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.2,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.85,
    },
    {
      type: 'toggle' as const,
      key: 'steepSlope',
      label: '急傾斜地の崩壊（がけ崩れ）',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'debrisFlow',
      label: '土石流',
      defaultValue: false,
    },
    {
      type: 'toggle' as const,
      key: 'landslide',
      label: '地すべり',
      defaultValue: false,
    },
  ];

  readonly legend = [
    { label: '土砂災害特別警戒区域（レッドゾーン）', color: '#dc2626' },
    { label: '土砂災害警戒区域（イエローゾーン）', color: '#facc15' },
  ];

  private steepSlopeLayer: Cesium.ImageryLayer | null = null;
  private debrisFlowLayer: Cesium.ImageryLayer | null = null;
  private landslideLayer: Cesium.ImageryLayer | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    this.steepSlopeLayer = viewer.imageryLayers.addImageryProvider(
      createGsiImageryProvider({
        url: DATA_SOURCES.gsiHazard.landslideSteepSlope,
        minimumLevel: 10,
        maximumLevel: 17,
        credit: '国土地理院 土砂災害警戒区域（急傾斜地）',
      })
    );

    this.debrisFlowLayer = viewer.imageryLayers.addImageryProvider(
      createGsiImageryProvider({
        url: DATA_SOURCES.gsiHazard.landslideDebrisFlow,
        minimumLevel: 10,
        maximumLevel: 17,
        credit: '国土地理院 土砂災害警戒区域（土石流）',
      })
    );

    this.landslideLayer = viewer.imageryLayers.addImageryProvider(
      createGsiImageryProvider({
        url: DATA_SOURCES.gsiHazard.landslideSlide,
        minimumLevel: 10,
        maximumLevel: 17,
        credit: '国土地理院 土砂災害警戒区域（地すべり）',
      })
    );
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.85;
    const steepSlope =
      typeof params.steepSlope === 'boolean' ? params.steepSlope : true;
    const debrisFlow =
      typeof params.debrisFlow === 'boolean' ? params.debrisFlow : false;
    const landslide =
      typeof params.landslide === 'boolean' ? params.landslide : false;

    if (this.steepSlopeLayer) {
      this.steepSlopeLayer.show = steepSlope;
      this.steepSlopeLayer.alpha = opacity;
    }
    if (this.debrisFlowLayer) {
      this.debrisFlowLayer.show = debrisFlow;
      this.debrisFlowLayer.alpha = opacity;
    }
    if (this.landslideLayer) {
      this.landslideLayer.show = landslide;
      this.landslideLayer.alpha = opacity;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      if (this.steepSlopeLayer) {
        viewer.imageryLayers.remove(this.steepSlopeLayer, true);
      }
      if (this.debrisFlowLayer) {
        viewer.imageryLayers.remove(this.debrisFlowLayer, true);
      }
      if (this.landslideLayer) {
        viewer.imageryLayers.remove(this.landslideLayer, true);
      }
    }
    this.steepSlopeLayer = null;
    this.debrisFlowLayer = null;
    this.landslideLayer = null;
  }
}
