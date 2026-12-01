import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

type QuakeScenario = 'toshin_nanbu' | 'taisho_kanto' | 'nankai_trough';
type StatMode = 'max' | 'avg';

interface SeismicFeature {
  type: 'Feature';
  properties: {
    code: string;
    toshin_nanbu: number | null;
    toshin_nanbu_max: number | null;
    taisho_kanto: number | null;
    taisho_kanto_max: number | null;
    nankai_trough: number | null;
    nankai_trough_max: number | null;
  };
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

const SCENARIO_LABEL: Record<QuakeScenario, string> = {
  toshin_nanbu: '都心南部直下地震（M7.3）',
  taisho_kanto: '大正関東地震（M8級）',
  nankai_trough: '南海トラフ巨大地震（M9級）',
};

/** 気象庁 震度階級・配色基準に準拠 */
function getIntensityMeta(val: number): {
  label: string;
  color: string;
  baseHeight: number;
  guidance: string;
} {
  if (val >= 6.5) {
    return {
      label: '震度7',
      color: '#9333ea',
      baseHeight: 55,
      guidance:
        '耐震性の低い木造建物は倒壊が多く、家具はほとんどが移動・転倒します。命を守る行動を最優先してください。',
    };
  }
  if (val >= 6.0) {
    return {
      label: '震度6強',
      color: '#991b1b',
      baseHeight: 40,
      guidance:
        '立っていることができず這わないと動けない揺れ。固定していない家具の大半が転倒し、エレベーターは停止します。',
    };
  }
  if (val >= 5.5) {
    return {
      label: '震度6弱',
      color: '#ef4444',
      baseHeight: 28,
      guidance:
        '立っていることが困難な揺れ。ブロック塀の倒壊や窓ガラスの破損、固定不足の家具の転倒に警戒が必要です。',
    };
  }
  if (val >= 5.0) {
    return {
      label: '震度5強',
      color: '#f97316',
      baseHeight: 18,
      guidance:
        '物につかまらないと歩くことが困難。棚の食器や本が落下し、補強されていないブロック塀が崩れることがあります。',
    };
  }
  return {
    label: '震度5弱以下',
    color: '#facc15',
    baseHeight: 10,
    guidance:
      '多くの人が恐怖を覚え、吊り下げ物の激しい揺れや不安定な家具の転倒が起きることがあります。',
  };
}

/**
 * 首都直下地震等 想定震度分布 3Dレイヤー（東京都総務局 公式50mメッシュ実データ集計）
 * 「都心南部直下地震」「大正関東地震」「南海トラフ巨大地震」の3シナリオを切替・3D立体表示
 */
export class SeismicIntensityLayer implements DisasterLayer {
  readonly id = 'seismic-intensity';
  readonly name = '首都直下地震 想定震度分布（公式3Dメッシュ）';
  readonly category = 'earthquake' as const;
  readonly description =
    '東京都「令和4年度 首都直下型地震等による東京の被害想定結果（都心南部直下地震 M7.3）」の公式50mメッシュ計測震度データ（品川区周辺59,822地点）を250mメッシュ単位で3D立体表示します。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '東京都総務局「令和4年度 首都直下型地震等による東京の被害想定結果（都心南部直下地震・計測震度50mメッシュ）」',
    sourceUrl:
      'https://catalog.data.metro.tokyo.lg.jp/dataset/t000003d2000000390',
    dataNote:
      '東京都公式オープンデータ（CC BY 4.0）の50mメッシュ計測震度をJIS 250m標準地域メッシュ単位（最大値・平均値・全684メッシュ）へ集計して描画しています。震度階級・配色は気象庁基準に準拠。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'statMode',
      label: '250mメッシュ集計方式',
      options: [
        { label: 'メッシュ内 最大計測震度（安全側評価）', value: 'max' },
        { label: 'メッシュ内 平均計測震度', value: 'avg' },
      ],
      defaultValue: 'max',
    },
    {
      type: 'slider' as const,
      key: 'heightScale',
      label: '3D高さ強調倍率',
      min: 0.5,
      max: 2.5,
      step: 0.5,
      defaultValue: 1.0,
      unit: 'x',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.2,
      max: 0.9,
      step: 0.05,
      defaultValue: 0.62,
    },
  ];

  readonly legend = [
    { label: '震度7（計測震度 6.5以上）', color: '#9333ea' },
    { label: '震度6強（6.0〜6.4）', color: '#991b1b' },
    { label: '震度6弱（5.5〜5.9）', color: '#ef4444' },
    { label: '震度5強（5.0〜5.4）', color: '#f97316' },
    { label: '震度5弱以下（4.9以下）', color: '#facc15' },
  ];

  private items: Array<{
    entity: Cesium.Entity;
    props: SeismicFeature['properties'];
  }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.seismicIntensityGeoJson);
    if (!res.ok) {
      throw new Error(
        `想定震度分布データの取得に失敗しました (HTTP ${res.status})`
      );
    }

    const geojson = (await res.json()) as { features?: SeismicFeature[] };
    if (viewer.isDestroyed()) return;

    const created: Array<{
      entity: Cesium.Entity;
      props: SeismicFeature['properties'];
    }> = [];

    for (const f of geojson.features ?? []) {
      const ring = f.geometry?.coordinates?.[0];
      if (!ring || ring.length < 4) continue;

      const flatCoords: number[] = [];
      for (const pt of ring) {
        flatCoords.push(pt[0], pt[1]);
      }

      const entity = viewer.entities.add({
        name: `想定震度メッシュ（${f.properties.code}）`,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flatCoords),
          height: 1.2,
          extrudedHeight: 20,
          material: Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.62),
          outline: true,
          outlineColor: Cesium.Color.BLACK.withAlpha(0.35),
        },
      });

      created.push({ entity, props: f.properties });
    }

    this.items = created;
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const scenario = (params.scenario as QuakeScenario) || 'toshin_nanbu';
    const statMode = (params.statMode as StatMode) || 'max';
    const heightScale =
      typeof params.heightScale === 'number' ? params.heightScale : 1.0;
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.62;

    for (const { entity, props } of this.items) {
      const rawVal =
        statMode === 'max'
          ? props[`${scenario}_max`]
          : props[scenario];

      if (rawVal === null || rawVal === undefined) {
        entity.show = false;
        continue;
      }

      entity.show = true;
      const meta = getIntensityMeta(rawVal);

      if (entity.polygon) {
        entity.polygon.extrudedHeight = new Cesium.ConstantProperty(
          meta.baseHeight * heightScale
        );
        entity.polygon.material = new Cesium.ColorMaterialProperty(
          Cesium.Color.fromCssColorString(meta.color).withAlpha(opacity)
        );
      }

      entity.name = `${SCENARIO_LABEL[scenario]}：${meta.label}（${props.code}）`;
      entity.properties = new Cesium.PropertyBag({
        種別: '東京都公式 想定震度分布（250m集計）',
        地震シナリオ: SCENARIO_LABEL[scenario],
        想定震度階級: meta.label,
        計測震度: `${rawVal.toFixed(2)}（${statMode === 'max' ? '250m内最大' : '250m内平均'}）`,
        '250mメッシュコード': props.code,
        揺れの目安: meta.guidance,
      });
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const { entity } of this.items) {
        viewer.entities.remove(entity);
      }
    }
    this.items = [];
  }
}
