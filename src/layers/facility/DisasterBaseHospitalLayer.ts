import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 東京都保健医療局「災害拠点病院・災害拠点連携病院」レイヤー（品川区内5病院）
 * 重篤傷病者の受入れや24時間緊急対応を担う高度災害医療機関を表示します。
 */
export class DisasterBaseHospitalLayer implements DisasterLayer {
  readonly id = 'disaster-base-hospitals';
  readonly name = '東京都 災害拠点病院・連携病院（品川区5病院）';
  readonly category = 'facility' as const;
  readonly description =
    '大規模災害時に重篤傷病者の受入れ・高度医療を担う東京都指定の「災害拠点病院（昭和大学病院・NTT東日本関東病院）」および「災害拠点連携病院」を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '東京都保健医療局「東京都の災害拠点病院・災害拠点連携病院一覧」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/',
    dataNote:
      '東京都保健医療局オープンデータCSVから品川区内5病院を抽出し、国土地理院公式住所検索APIで位置座標を付与しています。',
  };
  readonly attribution = '東京都保健医療局オープンデータ（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '病院名・区分ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '東京都災害拠点病院（重症・24時間対応・深紅）', color: '#991b1b' },
    { label: '東京都災害拠点連携病院（中等症・専門医療・桃赤）', color: '#e11d48' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(
      DATA_SOURCES.localBoundaries.disasterHospitalsGeoJson
    );
    if (!res.ok) {
      throw new Error(
        `災害拠点病院データの取得に失敗しました (HTTP ${res.status})`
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
      const name = String(p['名称'] || '災害拠点病院');
      const kind = String(p['病院区分'] || '東京都災害拠点病院');
      const isBase = kind === '東京都災害拠点病院';
      const color = Cesium.Color.fromCssColorString(
        isBase ? '#991b1b' : '#e11d48'
      );

      const entity = viewer.entities.add({
        name: `${name}（${kind}）`,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 64),
        point: {
          pixelSize: isBase ? 15 : 12,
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
            64,
          ]),
          width: isBase ? 3 : 2,
          material: color.withAlpha(0.85),
        },
        label: {
          text: isBase ? `[災害拠点] ${name}` : `[拠点連携] ${name}`,
          font: '700 12px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -15),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 9000),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          病院区分: kind,
          所在地: String(p['所在地'] || ''),
          電話番号: String(p['電話番号'] || ''),
          病床数目安: String(p['病床数目安'] || '情報なし'),
          ヘリポート: String(p['ヘリポート'] || '要確認'),
          役割: String(p['役割'] || ''),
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
    for (const e of this.entities) {
      if (e.label) e.label.show = new Cesium.ConstantProperty(showLabels);
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const e of this.entities) viewer.entities.remove(e);
    }
    this.entities = [];
  }
}
