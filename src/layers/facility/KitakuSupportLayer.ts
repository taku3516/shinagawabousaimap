import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type StoreTuple = [number, number, string, string];

/**
 * 東京都「災害時帰宅支援ステーション協力店舗（346店舗）」× 品川区「徒歩帰宅支援対象道路（3路線）」
 * 震災時の徒歩帰宅者に水道水・トイレ・道路情報を提供する協力店舗と公式徒歩帰宅ルートを表示します。
 */
export class KitakuSupportLayer implements DisasterLayer {
  readonly id = 'kitaku-support';
  readonly name = '帰宅支援ステーション（346店舗）＆徒歩帰宅道路';
  readonly category = 'facility' as const;
  readonly description =
    '震災時の徒歩帰宅者へ水道水・トイレ・道路情報を提供する東京都の「災害時帰宅支援ステーション協力店舗（品川区内346店舗）」と、品川区指定の「徒歩帰宅支援対象道路」を一体表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '東京都総務局「都内災害時帰宅支援ステーション協力店舗一覧（R7.3.31）」 / 品川区「徒歩帰宅支援対象道路」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/',
    dataNote:
      '東京都総務局オープンデータ（kitaku.shien.station_r7.3.31.csv）から品川区内346店舗を抽出し、品川区公式GeoJSON（tohokitakushiendoro.geojson）と統合しています。',
  };
  readonly attribution = '東京都総務局 / 品川区オープンデータ（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showStores',
      label: '帰宅支援ステーション（346店舗）を表示',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'showRoutes',
      label: '徒歩帰宅支援対象道路を表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '災害時帰宅支援ステーション協力店舗（緑）', color: '#10b981' },
    { label: '品川区 徒歩帰宅支援対象道路（青緑ライン）', color: '#0284c7' },
  ];

  private storeCollection: Cesium.PointPrimitiveCollection | null = null;
  private routeDataSource: Cesium.GeoJsonDataSource | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.kitakuSupportJson);
    if (!res.ok) {
      throw new Error(
        `帰宅支援ステーションデータの取得に失敗しました (HTTP ${res.status})`
      );
    }
    const data = (await res.json()) as {
      routes?: unknown;
      stores?: StoreTuple[];
    };
    if (viewer.isDestroyed()) return;

    // 1. 協力店舗 346点を PointPrimitiveCollection で高速描画
    const col = new Cesium.PointPrimitiveCollection();
    const storeColor = Cesium.Color.fromCssColorString('#10b981');
    for (const [lon, lat, name, addr] of data.stores ?? []) {
      col.add({
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 16),
        pixelSize: 7,
        color: storeColor,
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 1.5,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        id: {
          name: `${name}（帰宅支援ステーション）`,
          properties: {
            店舗名: name,
            所在地: addr,
            提供支援: '水道水・トイレ・地図等による道路情報・ラジオ等の通行可能情報（災害時）',
          },
        },
      });
    }
    this.storeCollection = viewer.scene.primitives.add(col);

    // 2. 品川区 徒歩帰宅支援対象道路 GeoJSON
    if (data.routes) {
      const ds = await Cesium.GeoJsonDataSource.load(data.routes, {
        clampToGround: true,
      });
      if (viewer.isDestroyed()) return;
      const routeColor = Cesium.Color.fromCssColorString('#0284c7');
      for (const entity of ds.entities.values) {
        entity.name = '品川区 徒歩帰宅支援対象道路';
        if (entity.polyline) {
          entity.polyline.width = new Cesium.ConstantProperty(6);
          entity.polyline.material = new Cesium.PolylineOutlineMaterialProperty({
            color: routeColor,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 2,
          });
        }
      }
      this.routeDataSource = ds;
      await viewer.dataSources.add(ds);
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const showStores =
      typeof params.showStores === 'boolean' ? params.showStores : true;
    const showRoutes =
      typeof params.showRoutes === 'boolean' ? params.showRoutes : true;

    if (this.storeCollection) {
      this.storeCollection.show = showStores;
    }
    if (this.routeDataSource) {
      this.routeDataSource.show = showRoutes;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      if (this.storeCollection) {
        viewer.scene.primitives.remove(this.storeCollection);
      }
      if (this.routeDataSource) {
        viewer.dataSources.remove(this.routeDataSource, true);
      }
    }
    this.storeCollection = null;
    this.routeDataSource = null;
  }
}
