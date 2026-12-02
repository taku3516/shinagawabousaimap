import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type MedicalFilter = 'all' | 'emergency' | 'school';

/**
 * 品川区 医療救護所レイヤー（緊急医療救護所 7カ所 + 学校医療救護所 13カ所）
 * 発災からの経過時間に応じた2種類の医療救護所を色分け表示します。
 */
export class MedicalAidLayer implements DisasterLayer {
  readonly id = 'medical-aid-stations';
  readonly name = '品川区 医療救護所（緊急7・学校13）';
  readonly category = 'facility' as const;
  readonly description =
    '大規模災害時の負傷者トリアージ・応急処置を行う緊急医療救護所（発災〜72時間・病院前7カ所）と学校医療救護所（72時間以降・13カ所）を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区公式「医療救護所一覧」（緊急7カ所・学校13カ所）',
    sourceUrl: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
    dataNote:
      '品川区公式ホームページ掲載の医療救護所20カ所（住所）に国土地理院公式住所検索APIで位置座標を付与しています。',
  };
  readonly attribution = '品川区公式「医療救護所一覧」 / 国土地理院';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'medicalFilter',
      label: '救護所区分フィルタ',
      options: [
        { label: 'すべて表示（20カ所）', value: 'all' },
        { label: '緊急医療救護所（発災〜72時間・7カ所）', value: 'emergency' },
        { label: '学校医療救護所（72時間以降・13カ所）', value: 'school' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '救護所名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '緊急医療救護所（発災〜72時間・病院前）', color: '#dc2626' },
    { label: '学校医療救護所（72時間以降・学校等）', color: '#f43f5e' },
  ];

  private entities: Array<{ entity: Cesium.Entity; isEmergency: boolean }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.medicalAidGeoJson);
    if (!res.ok) {
      throw new Error(
        `医療救護所データの取得に失敗しました (HTTP ${res.status})`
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
      const name = String(p['名称'] || '医療救護所');
      const kind = String(p['救護所区分'] || '医療救護所');
      const isEmergency = kind.includes('緊急');
      const color = Cesium.Color.fromCssColorString(
        isEmergency ? '#dc2626' : '#f43f5e'
      );

      const entity = viewer.entities.add({
        name: `${name}（${kind}）`,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 50),
        point: {
          pixelSize: isEmergency ? 14 : 11,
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
            50,
          ]),
          width: isEmergency ? 2.5 : 1.5,
          material: color.withAlpha(0.8),
        },
        label: {
          text: isEmergency ? `[緊急医療] ${name}` : `[学校救護] ${name}`,
          font: isEmergency
            ? '700 12px "Hiragino Sans", "Yu Gothic", sans-serif'
            : '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
            0,
            isEmergency ? 7000 : 4200
          ),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          施設名: name,
          救護所区分: kind,
          開設時期目安: String(p['開設時期目安'] || ''),
          住所: String(p['住所'] || '東京都品川区'),
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });
      this.entities.push({ entity, isEmergency });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.medicalFilter as MedicalFilter) || 'all';
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;

    for (const item of this.entities) {
      if (filter === 'emergency') {
        item.entity.show = item.isEmergency;
      } else if (filter === 'school') {
        item.entity.show = !item.isEmergency;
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
