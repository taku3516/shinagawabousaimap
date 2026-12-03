import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 応急給水槽（4カ所・貯水容量付）レイヤー
 * 東京都水道局の災害時給水ステーションとあわせて、都×区の断水給水網を補完します。
 */
export class EmergencyWaterTankLayer implements DisasterLayer {
  readonly id = 'emergency-water-tanks';
  readonly name = '品川区 応急給水槽（4カ所）';
  readonly category = 'facility' as const;
  readonly description =
    '品川区公式オープンデータの応急給水槽（1,500t×3・100t×1）を表示。東京都水道局の給水ステーションとあわせて断水時の水確保拠点を確認できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「応急給水槽の位置情報」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote: '品川区公式CSV（okyukyusuiso.csv）を使用しています。',
  };
  readonly attribution = '品川区「応急給水槽の位置情報」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '給水槽ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '品川区 応急給水槽（100t〜1,500t・シアン）', color: '#06b6d4' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.emergencyWaterTanksGeoJson);
    if (!res.ok) {
      throw new Error(`応急給水槽データの取得に失敗しました (HTTP ${res.status})`);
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
      const name = String(p['名称'] || '品川区 応急給水槽');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 52),
        point: {
          pixelSize: 13,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([lon, lat, 0, lon, lat, 52]),
          width: 2.2,
          material: color.withAlpha(0.85),
        },
        label: {
          text: `💧 ${name}`,
          font: 'bold 11.5px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6000),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || '品川区 応急給水槽'),
          貯水容量: String(p['貯水容量'] || ''),
          出典: String(p['出典'] || ''),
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
    for (const entity of this.entities) {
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
  }
}
