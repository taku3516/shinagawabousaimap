import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../core/types';

type RiskMetric = 'fire' | 'total' | 'collapse';
type RankFilter = 'all' | 'rank3_up' | 'rank4_up';

interface RegionalRiskRecord {
  name: string;
  groundType: string;
  collapseAmount: number;
  collapseOrder: number;
  collapseRank: number;
  fireAmount: number;
  fireOrder: number;
  fireRank: number;
  difficultyCoeff: number;
  totalAmount: number;
  totalOrder: number;
  totalRank: number;
}

interface FirebreakRoad {
  name: string;
  role: string;
  coordinates: number[]; // [lon, lat, ...]
}

/**
 * 東京都不燃化ポータル（kikendo_map.png）準拠のランク1〜5公式配色
 */
const RANK_COLORS: Record<number, string> = {
  5: '#6e2611', // ランク5: 茶褐色
  4: '#f04438', // ランク4: 赤
  3: '#ffa61a', // ランク3: オレンジ
  2: '#c4f24b', // ランク2: 黄緑
  1: '#d2f6fc', // ランク1: 薄水色
};

/**
 * 品川区の主要避難道路・延焼遮断帯（広幅員幹線道路・特定整備路線）
 */
const FIREBREAK_ROADS: FirebreakRoad[] = [
  {
    name: '中原街道（都道2号・主要延焼遮断帯）',
    role: '五反田〜平塚〜中延〜旗の台を結ぶ主要避難道路・延焼遮断帯',
    coordinates: [
      139.7235, 35.6262,
      139.7152, 35.6195,
      139.7098, 35.6132,
      139.7052, 35.6068,
      139.6992, 35.6012,
    ],
  },
  {
    name: '第二京浜（国道1号・主要延焼遮断帯）',
    role: '五反田〜戸越〜中延〜馬込方面を貫く広幅員幹線・延焼遮断帯',
    coordinates: [
      139.7235, 35.6262,
      139.7198, 35.6175,
      139.7165, 35.6105,
      139.7128, 35.6035,
      139.7098, 35.5955,
    ],
  },
  {
    name: '特定整備路線 補助第26号線（延焼遮断帯）',
    role: '武蔵小山〜荏原〜豊町〜大井町方面を結ぶ木密地域延焼遮断帯',
    coordinates: [
      139.7042, 35.6215,
      139.7098, 35.6168,
      139.7168, 35.6115,
      139.7235, 35.6078,
      139.7318, 35.6065,
    ],
  },
  {
    name: '特定整備路線 補助第29号線（延焼遮断帯）',
    role: '西大井・豊町・戸越エリアを南北に貫く延焼遮断帯・避難軸',
    coordinates: [
      139.7192, 35.6168,
      139.7198, 35.6105,
      139.7205, 35.6032,
      139.7212, 35.5948,
    ],
  },
  {
    name: '環状六号線 / 山手通り（主要延焼遮断帯）',
    role: '大崎・北品川・東品川を結ぶ広幅員幹線道路',
    coordinates: [
      139.7135, 35.6285,
      139.7242, 35.6225,
      139.7365, 35.6175,
      139.7465, 35.6145,
    ],
  },
  {
    name: '第一京浜（国道15号・主要避難軸）',
    role: '北品川〜南品川〜東大井〜南大井を結ぶ広域避難軸',
    coordinates: [
      139.7405, 35.6255,
      139.7418, 35.6155,
      139.7422, 35.6052,
      139.7398, 35.5952,
      139.7365, 35.5855,
    ],
  },
];

function normalizeChome(name: string): string {
  const kanjiDigits: Record<string, string> = {
    一: '1',
    二: '2',
    三: '3',
    四: '4',
    五: '5',
    六: '6',
    七: '7',
    八: '8',
    九: '9',
  };
  return name
    .replace(/\s+/g, '')
    .replace(/[０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/([一二三四五六七八九])丁目/g, (_, d: string) => `${kanjiDigits[d]}丁目`);
}

/**
 * 木造住宅密集地域・火災延焼／地域危険度レイヤー（全130町丁目・ランク1〜5公式実データ）
 * 東京都都市整備局「地震に関する地域危険度測定調査（第9回・令和4年9月公表）」公式CSV ×
 * 国勢調査 品川区全町丁目境界（TopoJSON）を100%結合して町丁目単位で正確に色分け表示します。
 */
export class FireSpreadLayer implements DisasterLayer {
  readonly id = 'fire-spread-risk';
  readonly name = '火災延焼・地域危険度（町丁目別 ランク1〜5）';
  readonly category = 'earthquake' as const;
  readonly description =
    '東京都都市整備局「地震に関する地域危険度測定調査（第9回）」の品川区全130町丁目実データを、公式の5段階配色で町丁目界ごとに色分け表示します。火災危険度・総合危険度・建物倒壊危険度の切替や延焼遮断帯の強調表示に対応しています。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '東京都都市整備局「地震に関する地域危険度測定調査（第9回・令和4年9月公表）」公式CSV',
    sourceUrl:
      'https://www.funenka.metro.tokyo.lg.jp/area-hazard-level/regional-risk-level/',
    dataNote:
      '東京都オープンデータカタログ公開の公式町丁目別一覧（all2.csv）を品川区全130町丁目境界へ正確に結合しています。主要避難道路（延焼遮断帯）は参考ルートラインとして重畳表示できます。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'metric',
      label: '表示する危険度指標',
      options: [
        { label: '総合危険度ランク（1〜5・公式マップ基準）', value: 'total' },
        { label: '火災危険度ランク（1〜5）', value: 'fire' },
        { label: '建物倒壊危険度ランク（1〜5）', value: 'collapse' },
      ],
      defaultValue: 'total',
    },
    {
      type: 'select' as const,
      key: 'rankFilter',
      label: '表示ランクフィルタ',
      options: [
        { label: 'すべて表示（ランク1〜5）', value: 'all' },
        { label: 'ランク3以上のみ', value: 'rank3_up' },
        { label: 'ランク4〜5のみ強調', value: 'rank4_up' },
      ],
      defaultValue: 'all',
    },
    {
      type: 'toggle' as const,
      key: 'showFirebreakRoads',
      label: '主要避難道路（延焼遮断帯）を強調表示',
      defaultValue: false,
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '町丁目塗りの不透明度',
      min: 0.15,
      max: 0.95,
      step: 0.05,
      defaultValue: 0.78,
    },
  ];

  readonly legend = [
    { label: 'ランク5（最も危険・茶褐色）', color: '#6e2611' },
    { label: 'ランク4（赤）', color: '#f04438' },
    { label: 'ランク3（オレンジ）', color: '#ffa61a' },
    { label: 'ランク2（黄緑）', color: '#c4f24b' },
    { label: 'ランク1（相対的に低い・薄水色）', color: '#d2f6fc' },
    { label: '主要避難道路（延焼遮断帯ライン）', color: '#10b981' },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;
  private townItems: Array<{
    entity: Cesium.Entity;
    record: RegionalRiskRecord;
  }> = [];
  private roadEntities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const [riskRes, ds] = await Promise.all([
      fetch(DATA_SOURCES.localBoundaries.regionalRiskJson),
      Cesium.GeoJsonDataSource.load(
        DATA_SOURCES.localBoundaries.chochomokuTopoJson,
        {
          clampToGround: false,
          strokeWidth: 1.5,
        }
      ),
    ]);

    if (!riskRes.ok) {
      throw new Error(
        `地域危険度実データの取得に失敗しました (HTTP ${riskRes.status})`
      );
    }

    const riskMap = (await riskRes.json()) as Record<
      string,
      RegionalRiskRecord
    >;

    if (viewer.isDestroyed()) return;

    const now = Cesium.JulianDate.now();
    const items: Array<{ entity: Cesium.Entity; record: RegionalRiskRecord }> =
      [];

    for (const entity of ds.entities.values) {
      const sName = String(entity.properties?.['S_NAME']?.getValue(now) || '');
      const key = normalizeChome(sName);
      const rec = riskMap[key];

      if (!rec) {
        // 測定対象外（海上の無名領域等）は非表示
        entity.show = false;
        continue;
      }

      entity.name = `品川区 ${rec.name}（地域危険度）`;
      entity.properties = new Cesium.PropertyBag({
        種別: '東京都 第9回 地震に関する地域危険度測定調査（公式実データ）',
        町丁目名: rec.name,
        火災危険度: `ランク ${rec.fireRank}（${rec.fireOrder}位 / ${rec.fireAmount} 棟/ha）`,
        総合危険度: `ランク ${rec.totalRank}（${rec.totalOrder}位 / ${rec.totalAmount} 棟/ha）`,
        建物倒壊危険度: `ランク ${rec.collapseRank}（${rec.collapseOrder}位 / ${rec.collapseAmount} 棟/ha）`,
        地盤分類: rec.groundType,
        災害時活動困難係数: String(rec.difficultyCoeff),
      });

      if (entity.polygon) {
        entity.polygon.height = new Cesium.ConstantProperty(1.8);
        entity.polygon.outline = new Cesium.ConstantProperty(true);
        entity.polygon.outlineColor = new Cesium.ConstantProperty(
          Cesium.Color.fromCssColorString('#0f172a').withAlpha(0.85)
        );
        entity.polygon.outlineWidth = new Cesium.ConstantProperty(1.5);
      }

      items.push({ entity, record: rec });
    }

    this.dataSource = ds;
    this.townItems = items;
    await viewer.dataSources.add(ds);

    // 主要避難道路（延焼遮断帯）強調ライン
    this.roadEntities = FIREBREAK_ROADS.map((road) => {
      const positions = Cesium.Cartesian3.fromDegreesArrayHeights(
        road.coordinates.reduce<number[]>((acc, val, idx) => {
          acc.push(val);
          if (idx % 2 === 1) acc.push(3.5);
          return acc;
        }, [])
      );
      return viewer.entities.add({
        name: road.name,
        polyline: {
          positions,
          width: 8,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.25,
            taperPower: 1.0,
            color: Cesium.Color.fromCssColorString('#10b981'),
          }),
        },
        properties: {
          種別: '主要避難道路（延焼遮断帯）',
          路線名: road.name,
          防災役割: road.role,
        },
      });
    });
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const metric = (params.metric as RiskMetric) || 'total';
    const rankFilter = (params.rankFilter as RankFilter) || 'all';
    const showFirebreakRoads =
      typeof params.showFirebreakRoads === 'boolean'
        ? params.showFirebreakRoads
        : false;
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.78;

    for (const { entity, record } of this.townItems) {
      const rank =
        metric === 'total'
          ? record.totalRank
          : metric === 'collapse'
            ? record.collapseRank
            : record.fireRank;

      if (rankFilter === 'rank4_up') {
        entity.show = rank >= 4;
      } else if (rankFilter === 'rank3_up') {
        entity.show = rank >= 3;
      } else {
        entity.show = true;
      }

      if (entity.polygon) {
        const cssColor = RANK_COLORS[rank] ?? '#bae6fd';
        entity.polygon.material = new Cesium.ColorMaterialProperty(
          Cesium.Color.fromCssColorString(cssColor).withAlpha(opacity)
        );
      }
    }

    for (const road of this.roadEntities) {
      road.show = showFirebreakRoads;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      if (this.dataSource) {
        viewer.dataSources.remove(this.dataSource, true);
      }
      for (const road of this.roadEntities) {
        viewer.entities.remove(road);
      }
    }
    this.dataSource = null;
    this.townItems = [];
    this.roadEntities = [];
  }
}
