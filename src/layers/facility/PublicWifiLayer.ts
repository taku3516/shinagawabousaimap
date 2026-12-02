import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 公衆 FREE Wi-Fi スポットレイヤー（全69カ所）
 * 災害時の携帯回線輻輳・通信途絶時に安否確認や公式防災情報取得に活用できる無料Wi-Fi拠点です。
 */
export class PublicWifiLayer implements DisasterLayer {
  readonly id = 'public-wifi';
  readonly name = '品川区 公衆 FREE Wi-Fi（69カ所）';
  readonly category = 'facility' as const;
  readonly description =
    '災害時の通信途絶・回線混雑時に安否確認や最新情報収集の助けになる品川区の公衆 FREE Wi-Fi スポット（69カ所）を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「FREE Wi-Fi」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式CSV（PublicWIFI.csv）を使用しています。',
  };
  readonly attribution = '品川区「FREE Wi-Fi」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: 'スポット名ラベルを表示',
      defaultValue: false,
    },
  ];

  readonly legend = [
    { label: '品川区 公衆 FREE Wi-Fi スポット（水青）', color: '#06b6d4' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.wifiGeoJson);
    if (!res.ok) {
      throw new Error(`Wi-Fiデータの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    if (viewer.isDestroyed()) return;

    const color = Cesium.Color.fromCssColorString('#06b6d4');
    for (const f of geojson.features ?? []) {
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties ?? {};
      const name = String(p['名称'] || '公衆 FREE Wi-Fi');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 32),
        point: {
          pixelSize: 9,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: name,
          show: false,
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
          住所: String(p['住所'] || '東京都品川区'),
          利用時間帯: String(p['利用時間帯'] || ''),
          フリー電源: String(p['フリー電源'] || '情報なし'),
          ...(p['電話番号'] ? { 電話番号: String(p['電話番号']) } : {}),
          _lon: lon,
          _lat: lat,
        },
      });
      this.entities.push(entity);
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : false;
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
