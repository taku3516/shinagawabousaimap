import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

type FirefightingFilter = 'all' | 'boka' | 'hydrant' | 'extinguisher';
type AssetType = 'B' | 'H' | 'F' | 'K' | 'A';
type CompactItem = [number, number, AssetType, string, string];

const TYPE_STYLE: Record<
  AssetType,
  { label: string; color: string; size: number; group: 'boka' | 'hydrant' | 'extinguisher' }
> = {
  B: { label: '防火水槽', color: '#2563eb', size: 8, group: 'boka' },
  H: { label: '消火栓', color: '#0ea5e9', size: 5.5, group: 'hydrant' },
  F: { label: '街頭消火器（粉末）', color: '#ef4444', size: 5, group: 'extinguisher' },
  K: { label: '街頭消火器（強化液）', color: '#f97316', size: 5, group: 'extinguisher' },
  A: { label: '街頭消火器（機械泡）', color: '#eab308', size: 5, group: 'extinguisher' },
};

/**
 * 品川区 初期消火・水利インフラレイヤー（防火水槽264・消火栓2,662・街頭消火器5,894＝計8,820点）
 * 大量ポイントを Cesium PointPrimitiveCollection で 60fps 高速描画します。
 */
export class FirefightingAssetsLayer implements DisasterLayer {
  readonly id = 'firefighting-assets';
  readonly name = '初期消火・水利（消火器・防火水槽・消火栓）';
  readonly category = 'earthquake' as const;
  readonly description =
    '木造住宅密集地域等の初期消火に不可欠な街頭消火器（約5,890基）・防火水槽（264カ所）・消火栓（2,662カ所）を高速表示します。町会の防災訓練やまち歩き点検に活用できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle:
      '品川区「防火水槽・消火栓・街頭消火器（粉末/強化液/機械泡）」オープンデータ（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '東京都オープンデータカタログ公開の品川区公式GeoJSON/CSV（計8,820点）を軽量統合して表示しています。',
  };
  readonly attribution = '品川区「防火水槽・消火栓・街頭消火器」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'assetFilter',
      label: '表示設備フィルタ',
      options: [
        { label: 'すべて表示（8,820点）', value: 'all' },
        { label: '防火水槽のみ（264カ所）', value: 'boka' },
        { label: '消火栓のみ（2,662カ所）', value: 'hydrant' },
        { label: '街頭消火器のみ（約5,890基）', value: 'extinguisher' },
      ],
      defaultValue: 'all',
    },
  ];

  readonly legend = [
    { label: '防火水槽（264カ所・青）', color: '#2563eb' },
    { label: '消火栓（2,662カ所・水色）', color: '#0ea5e9' },
    { label: '街頭消火器 粉末 / 強化液 / 機械泡（赤〜黄）', color: '#ef4444' },
  ];

  private collection: Cesium.PointPrimitiveCollection | null = null;
  private points: Array<{
    primitive: Cesium.PointPrimitive;
    group: 'boka' | 'hydrant' | 'extinguisher';
  }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.firefightingJson);
    if (!res.ok) {
      throw new Error(`初期消火設備データの取得に失敗しました (HTTP ${res.status})`);
    }
    const data = (await res.json()) as { items?: CompactItem[] };
    if (viewer.isDestroyed()) return;

    const col = new Cesium.PointPrimitiveCollection();
    const colorCache = new Map<AssetType, Cesium.Color>();
    for (const k of Object.keys(TYPE_STYLE) as AssetType[]) {
      colorCache.set(k, Cesium.Color.fromCssColorString(TYPE_STYLE[k].color));
    }

    for (const [lon, lat, type, label, detail] of data.items ?? []) {
      const style = TYPE_STYLE[type];
      if (!style) continue;
      const prim = col.add({
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 12),
        pixelSize: style.size,
        color: colorCache.get(type),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: type === 'B' ? 1.5 : 1,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        id: {
          name: label ? `${style.label}（${label}）` : style.label,
          properties: {
            設備種別: style.label,
            目標・番号: label || '情報なし',
            所在地・町会: detail || '東京都品川区',
          },
        },
      });
      this.points.push({ primitive: prim, group: style.group });
    }

    this.collection = viewer.scene.primitives.add(col);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.assetFilter as FirefightingFilter) || 'all';
    for (const item of this.points) {
      item.primitive.show = filter === 'all' || item.group === filter;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.collection && !viewer.isDestroyed()) {
      viewer.scene.primitives.remove(this.collection);
    }
    this.collection = null;
    this.points = [];
  }
}
