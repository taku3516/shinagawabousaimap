import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type ToiletFilter = 'all' | 'ostomate' | 'diaper' | 'care_bed';

/**
 * 品川区内 バリアフリートイレ（車いす使用者対応・オストメイト・おむつ交換台）レイヤー
 * 東京都福祉局「車椅子使用者対応トイレのバリアフリー情報（令和7年度更新版）」公式オープンデータを使用
 */
export class BarrierFreeToiletLayer implements DisasterLayer {
  readonly id = 'barrier-free-toilets';
  readonly name = '品川区 バリアフリートイレ（205施設）';
  readonly category = 'facility' as const;
  readonly description =
    '車いす対応・オストメイト・乳幼児おむつ交換台・介助用ベッドを備えた品川区内の公共施設トイレ（東京都福祉局 令和7年度公式データ）を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '東京都福祉局「車椅子使用者対応トイレのバリアフリー情報（令和7年度更新版）」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/',
    dataNote:
      '東京都オープンデータカタログ公開の公式CSVから品川区内の205施設を集約しています。災害時は施設の被災・断水状況により利用できない場合があります。',
  };
  readonly attribution = '東京都福祉局（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'filter',
      label: '設備絞り込み',
      options: [
        { label: 'すべて表示（車いす対応 205施設）', value: 'all' },
        { label: 'オストメイト対応ありのみ', value: 'ostomate' },
        { label: '乳幼児おむつ交換台ありのみ', value: 'diaper' },
        { label: '介助用ベッドありのみ', value: 'care_bed' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '施設名ラベルを表示',
      defaultValue: false,
    },
  ];

  readonly legend = [
    { label: 'バリアフリートイレ（車いす・オストメイト・おむつ交換台）', color: '#14b8a6' },
  ];

  private records: Array<{
    entity: Cesium.Entity;
    ostomate: boolean;
    diaper: boolean;
    careBed: boolean;
  }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.barrierFreeToiletsGeoJson);
    if (!res.ok) {
      throw new Error(`バリアフリートイレデータの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    if (viewer.isDestroyed()) return;

    const color = Cesium.Color.fromCssColorString('#14b8a6');
    for (const f of geojson.features ?? []) {
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties ?? {};
      const name = String(p['名称'] || 'バリアフリートイレ');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 32),
        point: {
          pixelSize: 9,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 1.8,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: name,
          show: false,
          font: '600 10.5px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -10),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2200),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || 'バリアフリートイレ'),
          所在地: String(p['所在地'] || ''),
          設置箇所数: String(p['設置箇所数'] || ''),
          設置フロア: String(p['設置フロア'] || ''),
          対応設備: String(p['対応設備'] || ''),
          オストメイト: String(p['オストメイト'] || ''),
          おむつ交換台: String(p['おむつ交換台'] || ''),
          介助用ベッド: String(p['介助用ベッド'] || ''),
          備考: p['備考'] ? String(p['備考']) : '',
          出典: String(p['出典'] || ''),
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });

      this.records.push({
        entity,
        ostomate: Boolean(p['_ostomate']),
        diaper: Boolean(p['_diaper']),
        careBed: Boolean(p['_careBed']),
      });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.filter as ToiletFilter) || 'all';
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : false;

    for (const r of this.records) {
      const matched =
        filter === 'all' ||
        (filter === 'ostomate' && r.ostomate) ||
        (filter === 'diaper' && r.diaper) ||
        (filter === 'care_bed' && r.careBed);
      r.entity.show = matched;
      if (r.entity.label) {
        r.entity.label.show = new Cesium.ConstantProperty(matched && showLabels);
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const r of this.records) {
        viewer.entities.remove(r.entity);
      }
    }
    this.records = [];
  }
}
