import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 消防署・消防出張所レイヤー（全7カ所）
 * 品川消防署・荏原消防署および各消防出張所の位置を表示します。
 */
export class FireStationLayer implements DisasterLayer {
  readonly id = 'fire-stations';
  readonly name = '品川区 消防署・消防出張所（7カ所）';
  readonly category = 'facility' as const;
  readonly description =
    '東京消防庁の品川消防署・荏原消防署および区内各消防出張所（計7カ所）の位置を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「消防署・消防出張所の位置情報」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式GeoJSON（firestation.geojson / shoboshutchojo.geojson）を使用しています。',
  };
  readonly attribution = '品川区「消防署・消防出張所の位置情報」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '署・出張所名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '消防署（本署・濃赤）', color: '#b91c1c' },
    { label: '消防出張所（朱赤）', color: '#ea580c' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.fireStationsGeoJson);
    if (!res.ok) {
      throw new Error(`消防署データの取得に失敗しました (HTTP ${res.status})`);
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
      const name = String(p['名称'] || '消防署');
      const kind = String(p['種別'] || '消防署');
      const isMain = kind.includes('本署');
      const color = Cesium.Color.fromCssColorString(
        isMain ? '#b91c1c' : '#ea580c'
      );

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 52),
        point: {
          pixelSize: isMain ? 14 : 11,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([
            lon,
            lat,
            0,
            lon,
            lat,
            52,
          ]),
          width: isMain ? 2.5 : 1.8,
          material: color.withAlpha(0.8),
        },
        label: {
          text: name,
          font: isMain
            ? '700 12px "Hiragino Sans", "Yu Gothic", sans-serif'
            : '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 7500),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          種別: kind,
          役割: '消火・救助・救急活動の拠点',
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
