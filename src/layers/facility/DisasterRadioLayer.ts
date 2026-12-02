import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 行政防災無線固定系スピーカーレイヤー（全133基）
 * 災害時の屋外拡声スピーカーの配置を確認でき、聞こえにくいエリアの把握に役立ちます。
 */
export class DisasterRadioLayer implements DisasterLayer {
  readonly id = 'disaster-radio';
  readonly name = '品川区 防災行政無線スピーカー（133基）';
  readonly category = 'facility' as const;
  readonly description =
    '災害時の避難情報・緊急放送を屋外へ伝達する品川区の防災行政無線固定系スピーカー（133基）の設置位置を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「行政防災無線固定系の位置情報」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式GeoJSON（musenkoteikei.geojson）を使用しています。',
  };
  readonly attribution = '品川区「行政防災無線固定系の位置情報」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showRange',
      label: '目安到達範囲（半径150m）を表示',
      defaultValue: false,
    },
  ];

  readonly legend = [
    { label: '防災行政無線スピーカー設置位置（青緑）', color: '#0ea5e9' },
  ];

  private pointEntities: Cesium.Entity[] = [];
  private rangeEntities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.disasterRadioGeoJson);
    if (!res.ok) {
      throw new Error(
        `防災行政無線データの取得に失敗しました (HTTP ${res.status})`
      );
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    if (viewer.isDestroyed()) return;

    const color = Cesium.Color.fromCssColorString('#0ea5e9');
    for (const f of geojson.features ?? []) {
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties ?? {};
      const name = String(p['名称'] || '防災行政無線スピーカー');

      const pt = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 28),
        point: {
          pixelSize: 8,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 1.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          種別: String(p['種別'] || '行政防災無線固定系'),
          案内: String(p['案内'] || ''),
          _lon: lon,
          _lat: lat,
        },
      });
      this.pointEntities.push(pt);

      const ring = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(lon, lat),
        show: false,
        ellipse: {
          semiMajorAxis: 150,
          semiMinorAxis: 150,
          material: color.withAlpha(0.14),
          outline: true,
          outlineColor: color.withAlpha(0.45),
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        },
      });
      this.rangeEntities.push(ring);
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const showRange =
      typeof params.showRange === 'boolean' ? params.showRange : false;
    for (const ring of this.rangeEntities) {
      ring.show = showRange;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const e of this.pointEntities) viewer.entities.remove(e);
      for (const e of this.rangeEntities) viewer.entities.remove(e);
    }
    this.pointEntities = [];
    this.rangeEntities = [];
  }
}
