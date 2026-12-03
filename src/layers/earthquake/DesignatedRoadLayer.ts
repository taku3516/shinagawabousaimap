import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type RoadFilter = 'all' | 'youchosa' | 'other';

/**
 * 品川区 指定道路現況図（要調査箇所・建築基準法42条2号/3号/4号道路）レイヤー
 * 狭あい道路や接道・幅員の確認が必要な「要調査箇所」を3Dマップ上で可視化し、
 * 災害時の緊急車両進入・避難経路の安全確認に活用できます。
 */
export class DesignatedRoadLayer implements DisasterLayer {
  readonly id = 'shinagawa-designated-roads';
  readonly name = '品川区 指定道路現況図・要調査箇所（328区域）';
  readonly category = 'earthquake' as const;
  readonly description =
    '品川区公式「指定道路現況図」から、幅員・接道確認が必要な要調査箇所および2号・3号・4号道路を表示。緊急車両通行や狭あい道路の把握に活用できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「指定道路現況図（要調査・2号/3号/4号道路）」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '品川区公式GeoJSON（youchosa / 2godoro / 3godoro / 4godoro）を統合しています。',
  };
  readonly attribution = '品川区「指定道路現況図」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'roadFilter',
      label: '表示対象',
      options: [
        { label: 'すべて（328区域）', value: 'all' },
        { label: '要調査箇所（幅員・接道注意）のみ', value: 'youchosa' },
        { label: '2号・3号・4号道路のみ', value: 'other' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.2,
      max: 0.9,
      step: 0.05,
      defaultValue: 0.6,
    },
  ];

  readonly legend = [
    { label: '要調査箇所（幅員・接道確認要・赤）', color: '#ef4444' },
    { label: '建築基準法42条 2号/3号/4号道路（橙）', color: '#f97316' },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;
  private entityMeta: Array<{ entity: Cesium.Entity; isYouchosa: boolean }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const ds = await Cesium.GeoJsonDataSource.load(
      DATA_SOURCES.localBoundaries.designatedRoadsGeoJson,
      { clampToGround: true }
    );
    if (viewer.isDestroyed()) return;

    this.dataSource = ds;
    this.entityMeta = [];
    const now = Cesium.JulianDate.now();
    for (const entity of ds.entities.values) {
      const code = String(entity.properties?.['_roadCode']?.getValue(now) || '');
      const isYouchosa = code === 'youchosa';
      this.entityMeta.push({ entity, isYouchosa });
    }
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const roadFilter = (params.roadFilter as RoadFilter) || 'all';
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.6;

    for (const item of this.entityMeta) {
      const visible =
        roadFilter === 'all' ||
        (roadFilter === 'youchosa' && item.isYouchosa) ||
        (roadFilter === 'other' && !item.isYouchosa);
      item.entity.show = visible;
      if (item.entity.polygon) {
        const baseColor = Cesium.Color.fromCssColorString(
          item.isYouchosa ? '#ef4444' : '#f97316'
        );
        item.entity.polygon.material = new Cesium.ColorMaterialProperty(
          baseColor.withAlpha(opacity)
        );
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.dataSource && !viewer.isDestroyed()) {
      viewer.dataSources.remove(this.dataSource, true);
    }
    this.dataSource = null;
    this.entityMeta = [];
  }
}
