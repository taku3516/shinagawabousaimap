import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type AreaScope = 'all' | 'shinagawa_only';

/**
 * 災害時給水ステーション（東京都水道局 公式オープンデータ）
 * 震災による断水時に飲料水の応急給水を行う給水拠点（確保水量・種別・所在地）を表示します。
 */
export class WaterStationLayer implements DisasterLayer {
  readonly id = 'water-stations';
  readonly name = '災害時給水ステーション（東京都水道局）';
  readonly category = 'facility' as const;
  readonly description =
    '震災による断水時に応急給水を受けられる東京都水道局の災害時給水ステーション（応急給水槽等）を表示します。品川区内拠点および区境付近の近隣区拠点を確認できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '東京都水道局「給水拠点一覧データ（令和7年12月更新）」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/',
    dataNote:
      '東京都水道局オープンデータ（kyoten_20251211.csv）から品川区内および区境近隣の給水拠点を抽出し、確保水量（m³）・種別・更新日を表示しています。',
  };
  readonly attribution = '東京都水道局「給水拠点一覧データ」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'areaScope',
      label: '表示範囲',
      options: [
        { label: '品川区内＋区境近隣拠点（すべて）', value: 'all' },
        { label: '品川区内の拠点のみ', value: 'shinagawa_only' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '拠点名・確保水量ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '品川区内の災害時給水ステーション（青）', color: '#0284c7' },
    { label: '区境付近の近隣区給水拠点（水色・参考）', color: '#38bdf8' },
  ];

  private entities: Array<{ entity: Cesium.Entity; inShinagawa: boolean }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.waterStationsGeoJson);
    if (!res.ok) {
      throw new Error(
        `給水ステーションデータの取得に失敗しました (HTTP ${res.status})`
      );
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
      const name = String(p['名称'] || '災害時給水ステーション');
      const inShinagawa = String(p['区分'] || '') === '品川区内';
      const volume = String(p['確保水量'] || '');
      const color = Cesium.Color.fromCssColorString(
        inShinagawa ? '#0284c7' : '#38bdf8'
      );

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 55),
        point: {
          pixelSize: inShinagawa ? 14 : 11,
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
            55,
          ]),
          width: inShinagawa ? 2.5 : 1.5,
          material: color.withAlpha(0.8),
        },
        label: {
          text: volume ? `${name}\n(給水 ${volume})` : name,
          font: '700 12px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 7000),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || ''),
          種別: String(p['種別'] || '災害時給水ステーション'),
          確保水量: volume || '情報なし',
          所在地: String(p['所在地'] || ''),
          情報更新日: String(p['情報更新日'] || ''),
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });
      this.entities.push({ entity, inShinagawa });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const scope = (params.areaScope as AreaScope) || 'all';
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;

    for (const item of this.entities) {
      item.entity.show = scope === 'all' || item.inShinagawa;
      if (item.entity.label) {
        item.entity.label.show = new Cesium.ConstantProperty(showLabels);
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const item of this.entities) {
        viewer.entities.remove(item.entity);
      }
    }
    this.entities = [];
  }
}
