import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import { createGsiImageryProvider } from '../../core/imageryHelper';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

/**
 * 洪水 浸水継続時間レイヤー（国土地理院 重ねるハザードマップ 公式ラスタタイル）
 * 浸水深50cm以上の浸水が解消されるまでの想定継続時間を可視化し、
 * 在宅避難・垂直避難時の水・食料・携帯トイレ備蓄日数の判断に役立てます。
 */
export class FloodDurationLayer implements DisasterLayer {
  readonly id = 'flood-duration';
  readonly name = '洪水 浸水継続時間（想定最大規模・公式）';
  readonly category = 'water' as const;
  readonly description =
    '想定最大規模の洪水発生時に、浸水深50cm以上の状態が解消されるまでの想定継続時間を表示します。在宅避難や垂直避難時の孤立リスク・備蓄日数の目安を確認できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '国土地理院 ハザードマップポータルサイト（浸水継続時間・想定最大規模）',
    sourceUrl: 'https://disaportal.gsi.go.jp/hazardmap/copyright/opendata.html',
    dataNote:
      '国土地理院が公式配信する浸水継続時間ラスタタイル（01_flood_l2_keizoku_data）を直接表示しています。',
  };

  readonly enabledDefault = false;

  readonly controls = [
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
    { label: '2週間以上', color: '#7e22ce' },
    { label: '1週間〜2週間未満', color: '#be185d' },
    { label: '3日〜1週間未満', color: '#ef4444' },
    { label: '1日〜3日未満', color: '#f97316' },
    { label: '12時間〜1日未満', color: '#facc15' },
    { label: '12時間未満', color: '#fef08a' },
  ];

  private imageryLayer: Cesium.ImageryLayer | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const provider = createGsiImageryProvider({
      url: DATA_SOURCES.gsiHazard.floodDuration,
      minimumLevel: 10,
      maximumLevel: 17,
      credit: '国土地理院 ハザードマップポータルサイト（浸水継続時間）',
    });
    this.imageryLayer = viewer.imageryLayers.addImageryProvider(provider);
    this.imageryLayer.alpha = 0.72;
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.72;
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
}
