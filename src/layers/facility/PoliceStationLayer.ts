import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 警察署・交番レイヤー（警察署4・交番33＝計37カ所）
 * 災害時の治安維持・避難誘導・落とし物や迷子相談の拠点となる警察署・交番を表示します。
 */
export class PoliceStationLayer implements DisasterLayer {
  readonly id = 'police-stations';
  readonly name = '品川区 警察署・交番（37カ所）';
  readonly category = 'facility' as const;
  readonly description =
    '品川区内の警察署（品川・大井・大崎・荏原の4署）および交番（33カ所）の位置を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「警察署・交番の位置情報」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式GeoJSON（policestation.geojson / koban.geojson）を使用しています。',
  };
  readonly attribution = '品川区「警察署・交番の位置情報」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '警察署・交番ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '警察署（4署・濃紺）', color: '#1e3a8a' },
    { label: '交番（33カ所・青）', color: '#3b82f6' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.policeGeoJson);
    if (!res.ok) {
      throw new Error(`警察署・交番データの取得に失敗しました (HTTP ${res.status})`);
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
      const name = String(p['名称'] || '交番');
      const kind = String(p['種別'] || '交番');
      const isMain = kind === '警察署';
      const color = Cesium.Color.fromCssColorString(
        isMain ? '#1e3a8a' : '#3b82f6'
      );

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, isMain ? 50 : 35),
        point: {
          pixelSize: isMain ? 13 : 9,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: isMain
          ? {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                lon,
                lat,
                0,
                lon,
                lat,
                50,
              ]),
              width: 2,
              material: color.withAlpha(0.8),
            }
          : undefined,
        label: {
          text: name,
          font: isMain
            ? '700 12px "Hiragino Sans", "Yu Gothic", sans-serif'
            : '600 10px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -12),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
            0,
            isMain ? 7500 : 2400
          ),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          種別: kind,
          役割: '災害時の避難誘導・治安維持・安全相談拠点',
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
      for (const e of this.entities) viewer.entities.remove(e);
    }
    this.entities = [];
  }
}
