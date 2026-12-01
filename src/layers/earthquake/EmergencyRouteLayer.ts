import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type RouteFilter = 'all' | 'primary' | 'secondary';

/**
 * 緊急輸送道路ネットワーク（PLATEAU 2025年度版 品川区 GeoJSON・54路線）
 * 地震等の災害発生時に救援物資・緊急車両の優先ルートとなる路線を可視化
 */
export class EmergencyRouteLayer implements DisasterLayer {
  readonly id = 'emergency-route';
  readonly name = '緊急輸送道路ネットワーク';
  readonly category = 'earthquake' as const;
  readonly description =
    '震災時の救助・救急・物資輸送の生命線となる第1次・第2次緊急輸送道路（首都高・第一京浜・中原街道・環状六号線等）を表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '東京都緊急輸送道路ネットワーク / Project PLATEAU（2025年度版）',
    sourceUrl: 'https://www.mlit.go.jp/plateau/',
    dataNote: 'PLATEAU公式配信の品川区緊急輸送道路GeoJSON（54路線）を読み込んでいます。',
  };
  readonly attribution = '東京都緊急輸送道路ネットワーク / Project PLATEAU';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'routeFilter',
      label: '路線区分フィルタ',
      options: [
        { label: 'すべて表示', value: 'all' },
        { label: '第1次緊急輸送道路のみ', value: 'primary' },
        { label: '第2次・その他のみ', value: 'secondary' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'slider' as const,
      key: 'lineWidth',
      label: 'ライン太さ',
      min: 2,
      max: 10,
      step: 1,
      defaultValue: 5,
      unit: 'px',
    },
  ];

  readonly legend = [
    { label: '第1次緊急輸送道路（最重要幹線）', color: '#ef4444' },
    { label: '第2次・その他緊急輸送道路', color: '#f97316' },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const ds = await Cesium.GeoJsonDataSource.load(
      DATA_SOURCES.plateau.emergencyRouteGeoJson,
      {
        clampToGround: true,
        strokeWidth: 5,
      }
    );
    if (viewer.isDestroyed()) return;

    const now = Cesium.JulianDate.now();
    for (const entity of ds.entities.values) {
      const routeName = entity.properties?.['路線名称']?.getValue(now);
      const kubun = entity.properties?.['区分']?.getValue(now);
      entity.name = routeName ? String(routeName) : '緊急輸送道路';

      if (entity.polyline) {
        const isPrimary = String(kubun || '').includes('１') || String(kubun || '').includes('1');
        const color = isPrimary
          ? Cesium.Color.fromCssColorString('#ef4444')
          : Cesium.Color.fromCssColorString('#f97316');
        entity.polyline.material = new Cesium.PolylineOutlineMaterialProperty({
          color,
          outlineColor: Cesium.Color.BLACK.withAlpha(0.65),
          outlineWidth: 1.5,
        });
      }
    }

    this.dataSource = ds;
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    if (!this.dataSource) return;

    const filter = (params.routeFilter as RouteFilter) || 'all';
    const lineWidth = typeof params.lineWidth === 'number' ? params.lineWidth : 5;
    const now = Cesium.JulianDate.now();

    for (const entity of this.dataSource.entities.values) {
      const kubun = String(entity.properties?.['区分']?.getValue(now) || '');
      const isPrimary = kubun.includes('１') || kubun.includes('1');

      if (filter === 'primary') {
        entity.show = isPrimary;
      } else if (filter === 'secondary') {
        entity.show = !isPrimary;
      } else {
        entity.show = true;
      }

      if (entity.polyline) {
        entity.polyline.width = new Cesium.ConstantProperty(lineWidth);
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
