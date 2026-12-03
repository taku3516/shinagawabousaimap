import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 子育て・児童施設（子育てネウボラ児童センター・区立幼稚園）レイヤー
 */
export class ChildcareFacilityLayer implements DisasterLayer {
  readonly id = 'childcare-facilities';
  readonly name = '品川区 子育て・児童施設（19施設）';
  readonly category = 'facility' as const;
  readonly description =
    '品川区公式オープンデータの「子育てネウボラ相談実施児童センター」および「区立幼稚園」の位置情報を表示します。発災時の引き渡し・子育て拠点確認に活用できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '品川区「子育てネウボラ相談実施児童センター一覧」「区立幼稚園」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ（品川区）公開の公式CSVから生成しています。',
  };
  readonly attribution = '品川区オープンデータ（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '施設名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '児童センター（子育てネウボラ）', color: '#f472b6' },
    { label: '区立幼稚園', color: '#fb923c' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.childcareFacilitiesGeoJson);
    if (!res.ok) {
      throw new Error(`子育て施設データの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    if (viewer.isDestroyed()) return;

    for (const f of geojson.features ?? []) {
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties ?? {};
      const name = String(p['名称'] || '子育て施設');
      const isCenter = p['_kind'] === 'children_center';
      const color = Cesium.Color.fromCssColorString(isCenter ? '#f472b6' : '#fb923c');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 44),
        point: {
          pixelSize: 10.5,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([lon, lat, 0, lon, lat, 44]),
          width: 1.6,
          material: color.withAlpha(0.75),
        },
        label: {
          text: name,
          font: '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -12),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3600),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || ''),
          所在地: String(p['所在地'] || ''),
          電話番号: String(p['電話番号'] || ''),
          実施曜日: p['実施曜日'] ? String(p['実施曜日']) : '',
          最寄り駅: p['最寄り駅'] ? String(p['最寄り駅']) : '',
          出典: String(p['出典'] || ''),
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });
      this.entities.push(entity);
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;
    for (const entity of this.entities) {
      if (entity.label) {
        entity.label.show = new Cesium.ConstantProperty(showLabels);
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const entity of this.entities) {
        viewer.entities.remove(entity);
      }
    }
    this.entities = [];
  }
}
