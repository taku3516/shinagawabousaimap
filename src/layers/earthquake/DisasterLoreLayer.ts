import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 国土地理院「自然災害伝承碑」（品川区・周辺 5基）レイヤー
 * 1923年関東大震災における品川海岸・旧大井町海岸等の実際の被災記録と石碑写真を確認できます。
 */
export class DisasterLoreLayer implements DisasterLayer {
  readonly id = 'gsi-disaster-lore';
  readonly name = '自然災害伝承碑（過去の実際の災害記録・5基）';
  readonly category = 'earthquake' as const;
  readonly description =
    '国土地理院登録の自然災害伝承碑（品川区 南大井・南品川の関東大震災供養塔など計5基）を表示。クリックで過去の被災伝承・実物石碑写真・東京都過去浸水実績図へアクセスできます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '国土地理院「自然災害伝承碑」公式オープンデータ',
    sourceUrl: 'https://www.gsi.go.jp/bousaichiri/denshouhi.html',
    dataNote:
      '国土地理院配信の公式GeoJSON（disaster_lore_all）から品川区（2基）および隣接区（3基）を抽出しています。',
  };
  readonly attribution = '国土地理院「自然災害伝承碑」';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '石碑名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '品川区 自然災害伝承碑（関東大震災・南大井/南品川）', color: '#dc2626' },
    { label: '隣接区 自然災害伝承碑（お台場・大森・池上）', color: '#9333ea' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.disasterLoreGeoJson);
    if (!res.ok) {
      throw new Error(`自然災害伝承碑データの取得に失敗しました (HTTP ${res.status})`);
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
      const name = String(p['名称'] || '自然災害伝承碑');
      const isShinagawa = Boolean(p['_isShinagawa']);
      const color = Cesium.Color.fromCssColorString(
        isShinagawa ? '#dc2626' : '#9333ea'
      );

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 58),
        point: {
          pixelSize: 13,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([lon, lat, 0, lon, lat, 58]),
          width: 2.2,
          material: color.withAlpha(0.85),
        },
        label: {
          text: `🪨 ${name}`,
          font: 'bold 11.5px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 7500),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || ''),
          災害名: String(p['災害名'] || ''),
          災害種別: String(p['災害種別'] || ''),
          建立年: String(p['建立年'] || ''),
          所在地: String(p['所在地'] || ''),
          伝承内容: String(p['伝承内容'] || ''),
          石碑写真: String(p['石碑写真'] || ''),
          過去浸水実績図: String(p['過去浸水実績図'] || ''),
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
