import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../core/types';

type LiquefactionRank = 'high' | 'medium' | 'low';
type RankFilter = 'all' | 'high_only' | 'high_and_medium';

interface LiquefactionFeature {
  type: 'Feature';
  properties: {
    code: string;
    rank: LiquefactionRank;
    pl: number | null;
    subsidence: number | null;
  };
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

/**
 * 東京都建設局「東京の液状化予測図（令和7年度改訂版 liqrmapR7）」の公式3段階区分・配色に準拠
 */
const RANK_STYLE: Record<
  LiquefactionRank,
  { label: string; color: string; height: number; advice: string }
> = {
  high: {
    label: '液状化の可能性が高い地域',
    color: '#ff66cc',
    height: 7,
    advice:
      '強い揺れで噴砂・地盤沈下・上下水道管破損のおそれがあります。飲料水・携帯トイレの備蓄や建物の耐震・地盤確認が重要です。',
  },
  medium: {
    label: '液状化の可能性がある地域',
    color: '#fde047',
    height: 4.5,
    advice:
      '局所的な地盤変状や道路段差、ライフラインへの影響に注意が必要です。',
  },
  low: {
    label: '液状化の可能性が低い地域',
    color: '#a3e635',
    height: 2,
    advice:
      '全体として液状化リスクは低いものの、盛土や旧河道・埋設管周辺では局所的な影響に留意してください。',
  },
};

/**
 * 液状化リスク予測メッシュレイヤー
 * 東京都建設局 土木技術支援・人材育成センター「東京の液状化予測図（令和7年度改訂版 liqrmapR7）」準拠
 */
export class LiquefactionLayer implements DisasterLayer {
  readonly id = 'liquefaction-risk';
  readonly name = '東京の液状化予測図（令和7年度改訂・250m）';
  readonly category = 'earthquake' as const;
  readonly description =
    '東京都建設局「東京の液状化予測図（令和7年度改訂版）」の品川区エリア250mメッシュを公式の3段階配色（ピンク：高い / 黄：可能性あり / 黄緑：低い）で再現しています。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '東京都建設局 土木技術支援・人材育成センター「東京の液状化予測図（令和7年度改訂版）」',
    sourceUrl:
      'https://doboku.metro.tokyo.lg.jp/start/03-jyouhou/ekijyouka/lhmap2.aspx',
    dataNote:
      '東京都建設局Web-GIS（liqrmapR7）の250m標準地域メッシュ判定を品川区全域（790メッシュ）抽出し、公式配色に合わせて表示しています。個別のボーリング柱状図等は元サイトをご確認ください。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'rankFilter',
      label: '表示リスク段階',
      options: [
        { label: 'すべて表示（高い・可能性あり・低い）', value: 'all' },
        { label: '「高い・可能性あり」のみ表示', value: 'high_and_medium' },
        { label: '「可能性が高い地域」のみ表示', value: 'high_only' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: 'メッシュ不透明度',
      min: 0.15,
      max: 0.85,
      step: 0.05,
      defaultValue: 0.55,
    },
    {
      type: 'toggle' as const,
      key: 'showGridOutline',
      label: 'メッシュ枠線を表示',
      defaultValue: false,
    },
  ];

  readonly legend = [
    { label: '液状化の可能性が高い地域', color: '#ff66cc' },
    { label: '液状化の可能性がある地域', color: '#fde047' },
    { label: '液状化の可能性が低い地域', color: '#a3e635' },
  ];

  private meshItems: Array<{
    entity: Cesium.Entity;
    rank: LiquefactionRank;
  }> = [];
  private opacity = 0.55;
  private showGridOutline = false;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.liquefaction250mGeoJson);
    if (!res.ok) {
      throw new Error(
        `液状化250mメッシュデータの取得に失敗しました (HTTP ${res.status})`
      );
    }

    const geojson = (await res.json()) as {
      features?: LiquefactionFeature[];
    };

    if (viewer.isDestroyed()) return;

    const created: Array<{
      entity: Cesium.Entity;
      rank: LiquefactionRank;
    }> = [];

    for (const f of geojson.features ?? []) {
      const { code, rank, pl, subsidence } = f.properties;
      const ring = f.geometry?.coordinates?.[0];
      if (!ring || ring.length < 4) continue;

      const style = RANK_STYLE[rank];
      if (!style) continue;

      const flatCoords: number[] = [];
      for (const pt of ring) {
        flatCoords.push(pt[0], pt[1]);
      }

      const baseColor = Cesium.Color.fromCssColorString(style.color);

      const entity = viewer.entities.add({
        name: `東京の液状化予測図（${style.label}）`,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flatCoords),
          height: 1.0,
          extrudedHeight: style.height,
          material: new Cesium.ColorMaterialProperty(
            new Cesium.CallbackProperty(
              () => baseColor.withAlpha(this.opacity),
              false
            )
          ),
          outline: new Cesium.CallbackProperty(
            () => this.showGridOutline,
            false
          ),
          outlineColor: new Cesium.CallbackProperty(
            () => baseColor.withAlpha(Math.min(0.95, this.opacity + 0.3)),
            false
          ),
        },
        properties: {
          種別: '東京の液状化予測図（令和7年度改訂版）',
          液状化判定: style.label,
          '250mメッシュコード': code,
          ...(pl !== null
            ? {
                '参考：都心南部直下PL値': `${pl.toFixed(2)}`,
              }
            : {}),
          ...(subsidence !== null
            ? {
                '参考：想定沈下量': `${subsidence.toFixed(3)} m（約 ${(subsidence * 100).toFixed(1)} cm）`,
              }
            : {}),
          防災アドバイス: style.advice,
          データ出典:
            '東京都建設局 土木技術支援・人材育成センター「東京の液状化予測図（令和7年度改訂版）」',
        },
      });

      created.push({ entity, rank });
    }

    this.meshItems = created;
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const filter = (params.rankFilter as RankFilter) || 'all';
    if (typeof params.opacity === 'number') {
      this.opacity = params.opacity;
    }
    if (typeof params.showGridOutline === 'boolean') {
      this.showGridOutline = params.showGridOutline;
    }

    for (const item of this.meshItems) {
      if (filter === 'high_only') {
        item.entity.show = item.rank === 'high';
      } else if (filter === 'high_and_medium') {
        item.entity.show = item.rank === 'high' || item.rank === 'medium';
      } else {
        item.entity.show = true;
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const item of this.meshItems) {
        viewer.entities.remove(item.entity);
      }
    }
    this.meshItems = [];
  }
}
