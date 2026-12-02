import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type DistrictFilter = 'all' | '品川地区' | '大崎地区' | '大井地区' | '荏原地区' | '八潮地区';

/**
 * 品川区 水防用土のう置場レイヤー（全54カ所・設置個数付）
 * 台風・集中豪雨時の浸水対策として区民が利用できる土のう置場を3Dピン＋個数ラベルで表示します。
 */
export class SandbagStationLayer implements DisasterLayer {
  readonly id = 'shinagawa-sandbags';
  readonly name = '品川区 水防用土のう置場（54カ所）';
  readonly category = 'water' as const;
  readonly description =
    '台風や集中豪雨時の浸水被害軽減のため、品川区が設置している水防用土のう置場（全54カ所）の位置・目標物・設置個数を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「水防用土のう置場一覧」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式CSV（donouokiba.csv・2025年12月公開）を使用しています。',
  };
  readonly attribution = '品川区「水防用土のう置場一覧」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'districtFilter',
      label: '地区フィルタ',
      options: [
        { label: 'すべて表示（54カ所）', value: 'all' },
        { label: '品川地区', value: '品川地区' },
        { label: '大崎地区', value: '大崎地区' },
        { label: '大井地区', value: '大井地区' },
        { label: '荏原地区', value: '荏原地区' },
        { label: '八潮地区', value: '八潮地区' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '置場・個数ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '土のう置場（200個以上・大拠点）', color: '#d97706' },
    { label: '土のう置場（200個未満）', color: '#f59e0b' },
  ];

  private entities: Array<{ entity: Cesium.Entity; district: string }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.sandbagsGeoJson);
    if (!res.ok) {
      throw new Error(`土のう置場データの取得に失敗しました (HTTP ${res.status})`);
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
      const name = String(p['名称'] || '土のう置場');
      const district = String(p['地区'] || '品川区');
      const count = Number(p['個数'] || 0);
      const target = String(p['目標'] || '');
      const isLarge = count >= 200;
      const color = Cesium.Color.fromCssColorString(
        isLarge ? '#d97706' : '#f59e0b'
      );

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 35),
        point: {
          pixelSize: isLarge ? 12 : 9,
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
            35,
          ]),
          width: 1.5,
          material: color.withAlpha(0.75),
        },
        label: {
          text: target
            ? `${target}${count > 0 ? ` (${count}個)` : ''}`
            : `土のう${count > 0 ? ` (${count}個)` : ''}`,
          font: '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -12),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2600),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          地区: district,
          住所: String(p['住所'] || '東京都品川区'),
          目標物: target || '情報なし',
          設置個数: String(p['設置個数表示'] || '要確認'),
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });
      this.entities.push({ entity, district });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.districtFilter as DistrictFilter) || 'all';
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;

    for (const item of this.entities) {
      item.entity.show = filter === 'all' || item.district === filter;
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
