import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 行政界レイヤー（PLATEAU 2025年度版 GeoJSON）
 */
export class ShinagawaBorderLayer implements DisasterLayer {
  readonly id = 'shinagawa-border';
  readonly name = '品川区 行政界ライン';
  readonly category = 'base' as const;
  readonly description = '品川区の行政区域境界を3Dマップ上に明示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '国土交通省 Project PLATEAU（2025年度版 品川区行政界GeoJSON）',
    sourceUrl: 'https://www.mlit.go.jp/plateau/',
    dataNote: 'PLATEAU公式配信の品川区行政界GeoJSONを読み込んでいます。',
  };
  readonly attribution = '国土交通省 Project PLATEAU（CC BY 4.0）';
  readonly enabledDefault = true;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '境界線の不透明度',
      min: 0.2,
      max: 1.0,
      step: 0.1,
      defaultValue: 0.85,
    },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const ds = await Cesium.GeoJsonDataSource.load(
      DATA_SOURCES.plateau.borderGeoJson,
      {
        stroke: Cesium.Color.fromCssColorString('#a78bfa'),
        fill: Cesium.Color.fromCssColorString('#a78bfa').withAlpha(0.05),
        strokeWidth: 3,
        clampToGround: true,
      }
    );
    if (viewer.isDestroyed()) return;
    this.dataSource = ds;
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    if (!this.dataSource) return;
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.85;
    const entities = this.dataSource.entities.values;
    for (const entity of entities) {
      if (entity.polygon) {
        entity.polygon.material = new Cesium.ColorMaterialProperty(
          Cesium.Color.fromCssColorString('#a78bfa').withAlpha(opacity * 0.06)
        );
        entity.polygon.outlineColor = new Cesium.ConstantProperty(
          Cesium.Color.fromCssColorString('#c4b5fd').withAlpha(opacity)
        );
      }
      if (entity.polyline) {
        entity.polyline.material = new Cesium.ColorMaterialProperty(
          Cesium.Color.fromCssColorString('#c4b5fd').withAlpha(opacity)
        );
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.dataSource && !viewer.isDestroyed()) {
      viewer.dataSources.remove(this.dataSource, true);
    }
    this.dataSource = null;
  }
}
