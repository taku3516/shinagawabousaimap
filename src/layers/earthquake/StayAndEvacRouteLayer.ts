import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 地区内残留地区・公式避難道路レイヤー（品川区オープンデータ CC BY 4.0）
 * 大規模火災時に広域避難場所へ行かず地区内にとどまれる不燃化エリア（5区域）と、
 * 広域避難場所へ向かう公式避難道路を表示します。
 */
export class StayAndEvacRouteLayer implements DisasterLayer {
  readonly id = 'stay-and-evac-routes';
  readonly name = '地区内残留地区 ＆ 公式避難道路';
  readonly category = 'earthquake' as const;
  readonly description =
    '不燃化が進み大規模地震火災時にも広域避難場所へ避難せず地区内にとどまれる「地区内残留地区（5区域）」と、品川区指定の「避難道路」を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「地区内残留地区・避難道路」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式GeoJSON（chikunaizanryuchiku.geojson / hinandoro.geojson）を使用しています。',
  };
  readonly attribution = '品川区「地区内残留地区・避難道路」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '地区内残留地区の不透明度',
      min: 0.1,
      max: 0.7,
      step: 0.05,
      defaultValue: 0.32,
    },
    {
      type: 'toggle' as const,
      key: 'showRoutes',
      label: '公式避難道路を表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '地区内残留地区（不燃化エリア・緑）', color: '#16a34a' },
    { label: '品川区 公式避難道路（青緑ライン）', color: '#0d9488' },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const ds = await Cesium.GeoJsonDataSource.load(
      DATA_SOURCES.localBoundaries.stayAndEvacRoutesGeoJson,
      {
        clampToGround: true,
      }
    );
    if (viewer.isDestroyed()) return;

    const now = Cesium.JulianDate.now();
    const stayColor = Cesium.Color.fromCssColorString('#16a34a');
    const routeColor = Cesium.Color.fromCssColorString('#0d9488');

    for (const entity of ds.entities.values) {
      const name = String(entity.properties?.['名称']?.getValue(now) || '地区内残留地区');
      const kind = String(entity.properties?.['区分']?.getValue(now) || '');
      entity.name = name;

      if (entity.polygon) {
        entity.polygon.material = new Cesium.ColorMaterialProperty(
          stayColor.withAlpha(0.32)
        );
        entity.polygon.outline = new Cesium.ConstantProperty(true);
        entity.polygon.outlineColor = new Cesium.ConstantProperty(
          stayColor.withAlpha(0.95)
        );
      }
      if (entity.polyline || kind === '避難道路') {
        if (entity.polyline) {
          entity.polyline.width = new Cesium.ConstantProperty(6);
          entity.polyline.material = new Cesium.PolylineOutlineMaterialProperty({
            color: routeColor,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 2,
          });
        }
      }
    }

    this.dataSource = ds;
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    if (!this.dataSource) return;
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.32;
    const showRoutes =
      typeof params.showRoutes === 'boolean' ? params.showRoutes : true;
    const stayColor = Cesium.Color.fromCssColorString('#16a34a');

    for (const entity of this.dataSource.entities.values) {
      if (entity.polygon) {
        entity.polygon.material = new Cesium.ColorMaterialProperty(
          stayColor.withAlpha(opacity)
        );
      }
      if (entity.polyline) {
        entity.show = showRoutes;
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.dataSource && !viewer.isDestroyed()) {
      viewer.dataSources.remove(this.dataSource, true);
    }
    this.dataSource = null;
  }
}
