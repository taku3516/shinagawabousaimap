import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type ShelterFilter = 'all' | 'wide' | 'local';

interface ShelterDetailRecord {
  name: string;
  category: string;
  address: string;
  phone: string;
  targetArea: string;
  targetChokai: string;
  elevationM: number | null;
  buildingHeightM: number | null;
  capacity: number | null;
  supportedHazards: string[];
}

function normalizeShelterKey(name: string): string {
  return String(name || '')
    .normalize('NFKC')
    .replace(/^品川区立/, '')
    .replace(/^区立/, '')
    .replace(/[\s　]/g, '')
    .trim();
}

/**
 * 品川区 避難施設・広域避難場所レイヤー（PLATEAU公式 131施設 GeoJSON + 品川区公式避難所CSV属性統合）
 * 各施設を3D空間上にピン＆垂直ポール＋ラベルで立体配置し、
 * クリックで収容人数・住所・対象町丁目・対象町会・災害別対応可否・電話番号・海抜を確認できます。
 */
export class ShelterLayer implements DisasterLayer {
  readonly id = 'shinagawa-shelters';
  readonly name = '品川区 避難所・広域避難場所（131施設）';
  readonly category = 'facility' as const;
  readonly description =
    '品川区内の指定避難所（小中学校等）および広域避難場所（大井競馬場・しながわ区民公園等）を3Dピンで表示します。品川区公式オープンデータと統合し、対象町丁目・対象町会・災害別対応可否・電話番号・海抜を確認できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '品川区「災害時等の避難所・広域避難場所」オープンデータ（CC BY 4.0） / Project PLATEAU',
    sourceUrl: 'https://bosai.city.shinagawa.tokyo.jp/hinan/bousai_map.html',
    dataNote:
      'PLATEAU公式配信の品川区避難施設GeoJSON（131施設）に、品川区公式オープンデータCSV（対象地区・対象町会・電話番号・海抜・災害別対応）を統合しています。最新の開設状況は品川区公式防災マップをご確認ください。',
  };
  readonly attribution = '品川区オープンデータ（CC BY 4.0） / Project PLATEAU';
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
    const [res, detailRes] = await Promise.all([
      fetch(DATA_SOURCES.plateau.sheltersGeoJson),
      fetch(DATA_SOURCES.localBoundaries.shelterDetailsJson).catch(() => null),
    ]);
    if (!res.ok) {
      throw new Error(`避難所データの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };

    let detailRecords: Record<string, ShelterDetailRecord> = {};
    if (detailRes && detailRes.ok) {
      const detailJson = (await detailRes.json()) as {
        records?: Record<string, ShelterDetailRecord>;
      };
      detailRecords = detailJson.records ?? {};
    }

    if (viewer.isDestroyed()) return;

    const features = geojson.features ?? [];
    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const props = f.properties ?? {};
      const name = String(props['名称'] || `避難施設 #${i + 1}`);
      const detail = detailRecords[normalizeShelterKey(name)];

      const kind = String(props['施設の種類'] || detail?.category || '避難所');
      const isWide = kind.includes('広域');
      const rawCapacity = props['収容人数'] ?? detail?.capacity;
      const capacity = rawCapacity
        ? `${Number(rawCapacity).toLocaleString()}人`
        : '情報なし';
      const address = String(props['住所'] || detail?.address || '東京都品川区');
      const pinColor = isWide
        ? Cesium.Color.fromCssColorString('#10b981')
        : Cesium.Color.fromCssColorString('#22d3ee');

      const entityProps: Record<string, unknown> = {
        施設の種類: kind,
        収容人数: capacity,
        住所: address,
      };
      if (detail?.phone) {
        entityProps['電話番号'] = detail.phone;
      }
      if (detail?.targetArea) {
        entityProps['対象町丁目'] = detail.targetArea;
      }
      if (detail?.targetChokai) {
        entityProps['対象町会・自治会'] = detail.targetChokai;
      }
      if (detail?.supportedHazards && detail.supportedHazards.length > 0) {
        entityProps['対応災害（公式）'] = detail.supportedHazards.join('・');
      } else {
        entityProps['対象災害'] = String(
          props['対象とする災害の分類'] || '一般避難'
        );
      }
      if (detail?.elevationM != null && Number.isFinite(detail.elevationM)) {
        entityProps['海抜'] = `${detail.elevationM}m`;
      } else if (props['高さ']) {
        entityProps['標高目安'] = `${props['高さ']}m`;
      }
      if (
        detail?.buildingHeightM != null &&
        Number.isFinite(detail.buildingHeightM)
      ) {
        entityProps['避難所高さ'] = `${detail.buildingHeightM}m`;
      }
      entityProps._isShelter = true;
      entityProps._lon = lon;
      entityProps._lat = lat;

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
        properties: entityProps,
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
