import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type RouteFilter = 'all' | 'primary' | 'secondary' | 'tertiary';
type RouteTier = 'primary' | 'secondary' | 'tertiary';

function classifyRouteTier(kubun: string): RouteTier {
  if (kubun.includes('１') || kubun.includes('1')) return 'primary';
  if (kubun.includes('２') || kubun.includes('2')) return 'secondary';
  return 'tertiary';
}

const TIER_COLORS: Record<RouteTier, string> = {
  primary: '#ef4444',
  secondary: '#f97316',
  tertiary: '#eab308',
};

/**
 * 緊急輸送道路ネットワーク（PLATEAU 2025年度版 品川区 GeoJSON・54路線）
 * 地震等の災害発生時に救援物資・緊急車両の優先ルートとなる第1次〜第3次路線を可視化
 */
export class EmergencyRouteLayer implements DisasterLayer {
  readonly id = 'emergency-route';
  readonly name = '緊急輸送道路ネットワーク（1次〜3次）';
  readonly category = 'earthquake' as const;
  readonly description =
    '震災時の救助・救急・物資輸送の生命線となる第1次・第2次・第3次緊急輸送道路（首都高・第一京浜・第二京浜・中原街道・環状六号線等）を区分別に表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '東京都緊急輸送道路ネットワーク計画 / Project PLATEAU（2025年度版）',
    sourceUrl: 'https://www.mlit.go.jp/plateau/',
    dataNote:
      'PLATEAU公式配信の品川区緊急輸送道路GeoJSON（54路線・第1次〜第3次区分、道路種別、路線名称）を表示しています。',
  };
  readonly attribution = '東京都緊急輸送道路ネットワーク / Project PLATEAU';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'routeFilter',
      label: '路線区分フィルタ',
      options: [
        { label: 'すべて表示（第1次〜第3次）', value: 'all' },
        { label: '第1次緊急輸送道路のみ', value: 'primary' },
        { label: '第2次緊急輸送道路のみ', value: 'secondary' },
        { label: '第3次緊急輸送道路のみ', value: 'tertiary' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '路線名ラベルを表示',
      defaultValue: false,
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
    { label: '第1次緊急輸送道路（最重要幹線・赤）', color: '#ef4444' },
    { label: '第2次緊急輸送道路（主要連絡路線・橙）', color: '#f97316' },
    { label: '第3次緊急輸送道路（補完路線・黄）', color: '#eab308' },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;
  private labelEntities: Array<{ entity: Cesium.Entity; tier: RouteTier }> = [];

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
    const labeledNames = new Set<string>();

    for (const entity of ds.entities.values) {
      const routeName = String(
        entity.properties?.['路線名称']?.getValue(now) || '緊急輸送道路'
      );
      const kubun = String(
        entity.properties?.['区分']?.getValue(now) || '緊急輸送道路'
      );
      const roadType = String(
        entity.properties?.['道路種別']?.getValue(now) || '情報なし'
      );
      const docName = String(
        entity.properties?.['資料名称']?.getValue(now) ||
          '東京都緊急輸送道路ネットワーク'
      );
      const docYear = String(
        entity.properties?.['資料年月']?.getValue(now) || ''
      );

      const tier = classifyRouteTier(kubun);
      entity.name = routeName;
      entity.properties = new Cesium.PropertyBag({
        路線名称: routeName,
        緊急輸送道路区分: kubun,
        道路種別: roadType,
        出典資料: docYear ? `${docName}（${docYear}年）` : docName,
        _tier: tier,
      });

      if (entity.polyline) {
        const color = Cesium.Color.fromCssColorString(TIER_COLORS[tier]);
        entity.polyline.material = new Cesium.PolylineOutlineMaterialProperty({
          color,
          outlineColor: Cesium.Color.BLACK.withAlpha(0.65),
          outlineWidth: 1.5,
        });

        // 同一路線名で重複しないように中点にラベルを配置
        if (!labeledNames.has(routeName)) {
          const positions = entity.polyline.positions?.getValue(now) as
            | Cesium.Cartesian3[]
            | undefined;
          if (positions && positions.length > 0) {
            const mid = positions[Math.floor(positions.length / 2)];
            const carto = Cesium.Cartographic.fromCartesian(mid);
            const labelPos = Cesium.Cartesian3.fromRadians(
              carto.longitude,
              carto.latitude,
              25
            );
            const labelEntity = viewer.entities.add({
              position: labelPos,
              show: false,
              label: {
                text: routeName,
                font: '700 11px "Hiragino Sans", "Yu Gothic", sans-serif',
                fillColor: Cesium.Color.WHITE,
                outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
                outlineWidth: 3,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                backgroundColor: color.withAlpha(0.85),
                showBackground: true,
                backgroundPadding: new Cesium.Cartesian2(5, 3),
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
                  0,
                  5500
                ),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
            });
            this.labelEntities.push({ entity: labelEntity, tier });
            labeledNames.add(routeName);
          }
        }
      }
    }

    this.dataSource = ds;
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    if (!this.dataSource) return;

    const filter = (params.routeFilter as RouteFilter) || 'all';
    const lineWidth =
      typeof params.lineWidth === 'number' ? params.lineWidth : 5;
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : false;
    const now = Cesium.JulianDate.now();

    for (const entity of this.dataSource.entities.values) {
      const tier =
        (entity.properties?.['_tier']?.getValue(now) as RouteTier) ||
        'tertiary';
      entity.show = filter === 'all' || filter === tier;

      if (entity.polyline) {
        const tierBonus = tier === 'primary' ? 1.5 : tier === 'secondary' ? 0.5 : 0;
        entity.polyline.width = new Cesium.ConstantProperty(
          lineWidth + tierBonus
        );
      }
    }

    for (const item of this.labelEntities) {
      item.entity.show =
        showLabels && (filter === 'all' || filter === item.tier);
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      if (this.dataSource) {
        viewer.dataSources.remove(this.dataSource, true);
      }
      for (const item of this.labelEntities) {
        viewer.entities.remove(item.entity);
      }
    }
    this.dataSource = null;
    this.labelEntities = [];
  }
}
