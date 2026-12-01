import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

/**
 * 品川区 公園情報レイヤー（PLATEAU 関連データセット GeoJSON）
 * 災害時の一時避難・オープンスペース確認用
 */
export class ParkLayer implements DisasterLayer {
  readonly id = 'shinagawa-parks';
  readonly name = '品川区 公園・オープンスペース（PLATEAU）';
  readonly category = 'facility' as const;
  readonly description =
    'PLATEAU 関連データセットの品川区公園情報（GeoJSON）を表示します。一時避難やオープンスペースの確認に活用できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle: '国土交通省 Project PLATEAU（品川区 公園情報 GeoJSON）',
    sourceUrl: 'https://www.geospatial.jp/ckan/dataset/plateau-13109-shinagawa-ku-2025',
    dataNote: 'PLATEAU公式配信の品川区公園情報GeoJSONを読み込んでいます（CC BY 4.0）。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.2,
      max: 1.0,
      step: 0.1,
      defaultValue: 0.85,
    },
  ];

  readonly legend = [{ label: '公園・緑地（一時避難スペース）', color: '#4ade80' }];

  private dataSource: Cesium.GeoJsonDataSource | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const ds = await Cesium.GeoJsonDataSource.load(
      DATA_SOURCES.plateau.parkGeoJson,
      {
        stroke: Cesium.Color.fromCssColorString('#16a34a'),
        fill: Cesium.Color.fromCssColorString('#4ade80').withAlpha(0.55),
        strokeWidth: 2,
        clampToGround: false,
      }
    );

    if (viewer.isDestroyed()) return;

    const now = Cesium.JulianDate.now();
    for (const entity of ds.entities.values) {
      const name =
        entity.properties?.['名称']?.getValue(now) ||
        entity.properties?.['公園名']?.getValue(now) ||
        entity.name ||
        '公園';
      entity.name = String(name);
      if (entity.polygon) {
        entity.polygon.height = new Cesium.ConstantProperty(1.2);
        entity.polygon.outline = new Cesium.ConstantProperty(true);
      }
      if (entity.billboard) {
        entity.billboard = undefined;
        entity.point = new Cesium.PointGraphics({
          pixelSize: 8,
          color: Cesium.Color.fromCssColorString('#4ade80'),
          outlineColor: Cesium.Color.fromCssColorString('#052e16'),
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        });
      }
    }

    this.dataSource = ds;
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    if (!this.dataSource) return;
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.85;
    const fill = Cesium.Color.fromCssColorString('#4ade80').withAlpha(
      opacity * 0.65
    );
    const stroke = Cesium.Color.fromCssColorString('#16a34a').withAlpha(opacity);

    for (const entity of this.dataSource.entities.values) {
      if (entity.polygon) {
        entity.polygon.material = new Cesium.ColorMaterialProperty(fill);
        entity.polygon.outlineColor = new Cesium.ConstantProperty(stroke);
      }
      if (entity.point) {
        entity.point.color = new Cesium.ConstantProperty(
          Cesium.Color.fromCssColorString('#4ade80').withAlpha(opacity)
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
