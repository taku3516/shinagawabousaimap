import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 二次避難所（福祉避難所・要配慮者向け）レイヤー（全25カ所）
 * 高齢者・障害者・乳幼児など一般の避難所での生活が困難な要配慮者を受け入れる福祉避難所を表示します。
 */
export class SecondaryShelterLayer implements DisasterLayer {
  readonly id = 'secondary-shelters';
  readonly name = '品川区 二次避難所・福祉避難所（25カ所）';
  readonly category = 'facility' as const;
  readonly description =
    '高齢者・障害者・乳幼児など要配慮者を受け入れる品川区の二次避難所（福祉避難所・25カ所）を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「二次避難所の位置情報」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式GeoJSON（2hinansho.geojson）を使用しています。発災時の開設状況は区の案内をご確認ください。',
  };
  readonly attribution = '品川区「二次避難所の位置情報」（CC BY 4.0）';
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
    { label: '二次避難所・福祉避難所（要配慮者向け・桃紫）', color: '#a855f7' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.secondarySheltersGeoJson);
    if (!res.ok) {
      throw new Error(`二次避難所データの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    if (viewer.isDestroyed()) return;

    const color = Cesium.Color.fromCssColorString('#a855f7');
    for (const f of geojson.features ?? []) {
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties ?? {};
      const name = String(p['名称'] || '二次避難所');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 48),
        point: {
          pixelSize: 11,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([
            lon,
            lat,
            0,
            lon,
            lat,
            48,
          ]),
          width: 1.8,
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
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3800),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          施設区分: String(p['施設区分'] || '二次避難所（福祉避難所）'),
          利用案内: String(p['利用案内'] || ''),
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
