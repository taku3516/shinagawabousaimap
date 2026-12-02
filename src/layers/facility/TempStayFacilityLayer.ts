import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type FacilityFilter = 'all' | 'public' | 'private';

/**
 * 品川区 帰宅困難者 一時滞在施設レイヤー（品川区公式オープンデータ）
 * 発災時に交通機関が停止した際、帰宅困難者を一時的に受け入れる区施設・民間協力施設を表示します。
 */
export class TempStayFacilityLayer implements DisasterLayer {
  readonly id = 'temp-stay-facilities';
  readonly name = '帰宅困難者 一時滞在施設';
  readonly category = 'facility' as const;
  readonly description =
    '大規模地震等で公共交通機関が停止した際に、駅周辺等で帰宅困難者を一時的に受け入れる品川区の区施設・民間協力施設を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「一時滞在施設一覧」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式CSV（ichijitaizaishisetsuichiran.csv・2025年12月公開）を使用しています。',
  };
  readonly attribution = '品川区「一時滞在施設一覧」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'facilityFilter',
      label: '施設種別フィルタ',
      options: [
        { label: 'すべて表示', value: 'all' },
        { label: '区施設のみ', value: 'public' },
        { label: '民間施設等のみ', value: 'private' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '施設名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '一時滞在施設（区施設・藍）', color: '#4f46e5' },
    { label: '一時滞在施設（民間協力施設等・紫）', color: '#8b5cf6' },
  ];

  private entities: Array<{ entity: Cesium.Entity; isPublic: boolean }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.tempStayGeoJson);
    if (!res.ok) {
      throw new Error(
        `一時滞在施設データの取得に失敗しました (HTTP ${res.status})`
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
      const name = String(p['名称'] || '一時滞在施設');
      const kind = String(p['種別'] || '区施設');
      const isPublic = kind.includes('区');
      const color = Cesium.Color.fromCssColorString(
        isPublic ? '#4f46e5' : '#8b5cf6'
      );

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 45),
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
            45,
          ]),
          width: 1.8,
          material: color.withAlpha(0.8),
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
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 4200),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          施設名称: name,
          種別: kind,
          住所: String(p['住所'] || '東京都品川区'),
          用途: '帰宅困難者の一時受入れ（発災時）',
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });
      this.entities.push({ entity, isPublic });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.facilityFilter as FacilityFilter) || 'all';
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;

    for (const item of this.entities) {
      if (filter === 'public') {
        item.entity.show = item.isPublic;
      } else if (filter === 'private') {
        item.entity.show = !item.isPublic;
      } else {
        item.entity.show = true;
      }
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
