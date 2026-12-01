import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type ShelterFilter = 'all' | 'wide' | 'local';

/**
 * 品川区 避難施設・広域避難場所レイヤー（PLATEAU公式 131施設 GeoJSON）
 * 各施設を3D空間上にピン＆垂直ポール＋ラベルで立体配置し、
 * クリックで収容人数・住所・施設種別を確認できます。
 */
export class ShelterLayer implements DisasterLayer {
  readonly id = 'shinagawa-shelters';
  readonly name = '品川区 避難所・広域避難場所（131施設）';
  readonly category = 'facility' as const;
  readonly description =
    '品川区内の指定避難所（小中学校等）および広域避難場所（大井競馬場・しながわ区民公園等）を3Dピンで表示します。ピンをクリックすると収容人数や住所の確認、地上視点（歩行目線）への移動ができます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区 / Project PLATEAU 避難施設オープンデータ（131施設）',
    sourceUrl: 'https://bosai.city.shinagawa.tokyo.jp/hinan/bousai_map.html',
    dataNote: 'PLATEAU公式配信の品川区避難施設GeoJSON実データを使用しています。最新の開設状況は品川区公式防災マップをご確認ください。',
  };
  readonly attribution = '品川区 / Project PLATEAU 避難施設オープンデータ';
  readonly enabledDefault = true;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'shelterType',
      label: '施設種別フィルタ',
      options: [
        { label: 'すべて表示（131施設）', value: 'all' },
        { label: '広域避難場所のみ', value: 'wide' },
        { label: '避難所のみ', value: 'local' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '施設名ラベルを表示',
      defaultValue: true,
    },
    {
      type: 'slider' as const,
      key: 'pinHeight',
      label: '3Dピン浮上高さ',
      min: 20,
      max: 140,
      step: 10,
      defaultValue: 60,
      unit: 'm',
    },
  ];

  readonly legend = [
    { label: '広域避難場所（大規模・緑）', color: '#10b981' },
    { label: '指定避難所（学校・区施設・青緑）', color: '#22d3ee' },
  ];

  private entities: Cesium.Entity[] = [];
  private shelterMeta = new Map<
    string,
    { isWide: boolean; lon: number; lat: number }
  >();

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.plateau.sheltersGeoJson);
    if (!res.ok) {
      throw new Error(`避難所データの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };

    if (viewer.isDestroyed()) return;

    const features = geojson.features ?? [];
    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const props = f.properties ?? {};
      const name = String(props['名称'] || `避難施設 #${i + 1}`);
      const kind = String(props['施設の種類'] || '避難所');
      const isWide = kind.includes('広域');
      const capacity = props['収容人数'] ? `${Number(props['収容人数']).toLocaleString()}人` : '情報なし';
      const address = String(props['住所'] || '東京都品川区');
      const pinColor = isWide
        ? Cesium.Color.fromCssColorString('#10b981')
        : Cesium.Color.fromCssColorString('#22d3ee');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 60),
        point: {
          pixelSize: isWide ? 14 : 9,
          color: pinColor,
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
            60,
          ]),
          width: isWide ? 2.5 : 1.5,
          material: pinColor.withAlpha(0.75),
        },
        label: {
          text: name,
          font: isWide
            ? '700 13px "Hiragino Sans", "Yu Gothic", sans-serif'
            : '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
            0,
            isWide ? 9000 : 2800
          ),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          施設の種類: kind,
          収容人数: capacity,
          住所: address,
          対象災害: String(props['対象とする災害の分類'] || '一般避難'),
          標高目安: props['高さ'] ? `${props['高さ']}m` : '情報なし',
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });

      this.entities.push(entity);
      this.shelterMeta.set(entity.id, { isWide, lon, lat });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.shelterType as ShelterFilter) || 'all';
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;
    const pinHeight =
      typeof params.pinHeight === 'number' ? params.pinHeight : 60;

    for (const entity of this.entities) {
      const meta = this.shelterMeta.get(entity.id);
      if (!meta) continue;

      if (filter === 'wide') {
        entity.show = meta.isWide;
      } else if (filter === 'local') {
        entity.show = !meta.isWide;
      } else {
        entity.show = true;
      }

      const h = meta.isWide ? pinHeight + 25 : pinHeight;
      entity.position = new Cesium.ConstantPositionProperty(
        Cesium.Cartesian3.fromDegrees(meta.lon, meta.lat, h)
      );
      if (entity.polyline) {
        entity.polyline.positions = new Cesium.ConstantProperty(
          Cesium.Cartesian3.fromDegreesArrayHeights([
            meta.lon,
            meta.lat,
            0,
            meta.lon,
            meta.lat,
            h,
          ])
        );
      }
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
    this.shelterMeta.clear();
  }
}
