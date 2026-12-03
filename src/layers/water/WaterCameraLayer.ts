import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 東京都公式 河川監視カメラ（建設局）＆ 海面・水門ライブカメラ（港湾局）レイヤー
 * 目黒川・目黒川水門（東品川）・荏原調節池上流・東京湾水門の公式YouTubeライブ映像へ1タップ直結します。
 */
export class WaterCameraLayer implements DisasterLayer {
  readonly id = 'water-live-cameras';
  readonly name = '東京都 河川・水門ライブカメラ（19基）';
  readonly category = 'water' as const;
  readonly description =
    '目黒川水門（東品川）・目黒川（荏原調節池上流等）・東京湾水門の東京都公式ライブカメラ位置を表示。クリックで公式YouTubeライブ映像・水位システムへ直結します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '東京都建設局「河川監視カメラ位置情報データ」・東京都港湾局「海面ライブカメラ位置情報データ」（CC BY 4.0）',
    sourceUrl: 'https://www.kasen-suibo.metro.tokyo.lg.jp/im/uryosuii/tsim0102g.html',
    dataNote:
      '東京都オープンデータカタログ公開の公式CSV（緯度経度・YouTubeライブURL付）から品川区・周辺流域の19基を抽出しています。',
  };
  readonly attribution = '東京都建設局・東京都港湾局（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: 'カメラ名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '河川監視カメラ（目黒川等・東京都建設局）', color: '#0ea5e9' },
    { label: '海面・水門ライブカメラ（目黒川水門等・東京都港湾局）', color: '#6366f1' },
  ];

  private entities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.waterCamerasGeoJson);
    if (!res.ok) {
      throw new Error(`河川・水門ライブカメラデータの取得に失敗しました (HTTP ${res.status})`);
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
      const name = String(p['名称'] || 'ライブカメラ');
      const isSea = p['_cameraType'] === 'sea';
      const color = Cesium.Color.fromCssColorString(isSea ? '#6366f1' : '#0ea5e9');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 54),
        point: {
          pixelSize: 12,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2.2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([lon, lat, 0, lon, lat, 54]),
          width: 2,
          material: color.withAlpha(0.8),
        },
        label: {
          text: `📹 ${name}`,
          font: 'bold 11px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6500),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || ''),
          '河川・水域': String(p['河川・水域'] || ''),
          ライブ映像URL: String(p['ライブ映像URL'] || ''),
          公式水位システム: String(p['公式水位システム'] || ''),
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
