import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

type DistrictId = 'shinagawa' | 'osaki' | 'oi' | 'ebara' | 'yashio';

interface DistrictMeta {
  id: DistrictId;
  name: string;
  shortName: string;
  color: string;
  centers: string;
  townBases: string[];
}

/**
 * 品川区公式 5大地区区分（全27町名・全131町丁目を100%網羅）
 */
const FIVE_DISTRICTS: DistrictMeta[] = [
  {
    id: 'shinagawa',
    name: '品川地区',
    shortName: '品川地区',
    color: '#2563eb',
    centers: '品川第一地域センター・品川第二地域センター',
    townBases: ['北品川', '東品川', '南品川', '西品川', '広町'],
  },
  {
    id: 'osaki',
    name: '大崎地区',
    shortName: '大崎地区',
    color: '#7c3aed',
    centers: '大崎第一地域センター・大崎第二地域センター',
    townBases: ['大崎', '上大崎', '東五反田', '西五反田'],
  },
  {
    id: 'oi',
    name: '大井地区',
    shortName: '大井地区',
    color: '#0891b2',
    centers: '大井第一・大井第二・大井第三地域センター',
    townBases: ['大井', '東大井', '南大井', '西大井', '勝島'],
  },
  {
    id: 'ebara',
    name: '荏原地区',
    shortName: '荏原地区',
    color: '#ea580c',
    centers: '荏原第一〜第五地域センター',
    townBases: [
      '荏原',
      '小山',
      '小山台',
      '戸越',
      '中延',
      '西中延',
      '東中延',
      '旗の台',
      '平塚',
      '豊町',
      '二葉',
    ],
  },
  {
    id: 'yashio',
    name: '八潮地区',
    shortName: '八潮地区',
    color: '#059669',
    centers: '八潮地域センター',
    townBases: ['八潮', '東八潮'],
  },
];

function resolveDistrict(townName: string): DistrictMeta {
  const base = townName.replace(/[一二三四五六七八九０-９0-9]+丁目$/, '').trim();
  for (const d of FIVE_DISTRICTS) {
    if (d.townBases.includes(base)) return d;
  }
  return FIVE_DISTRICTS[0];
}

interface TopoJsonDoc {
  transform?: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: Record<
    string,
    {
      geometries: Array<{
        type: string;
        arcs: unknown;
        properties?: Record<string, unknown>;
      }>;
    }
  >;
}

function decodeArcs(topo: TopoJsonDoc): Array<Array<[number, number]>> {
  if (topo.transform) {
    const { scale, translate } = topo.transform;
    return topo.arcs.map((arc) => {
      let x = 0;
      let y = 0;
      return arc.map((pt) => {
        x += pt[0];
        y += pt[1];
        return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
      });
    });
  }
  return topo.arcs.map((arc) =>
    arc.map((pt) => [pt[0], pt[1]] as [number, number])
  );
}

function stitchRing(
  decodedArcs: Array<Array<[number, number]>>,
  arcIndices: number[]
): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  for (const rawIdx of arcIndices) {
    const reversed = rawIdx < 0;
    const idx = reversed ? ~rawIdx : rawIdx;
    const arc = decodedArcs[idx];
    if (!arc) continue;
    const pts = reversed ? [...arc].reverse() : arc;
    for (let i = coords.length > 0 ? 1 : 0; i < pts.length; i++) {
      coords.push(pts[i]);
    }
  }
  return coords;
}

/**
 * 品川区 5大地区境界レイヤー（品川・大崎・大井・荏原・八潮）
 * 令和2年国勢調査 町丁・字等別境界（全131町丁目）を品川区公式5地区へ集約して色分け表示
 */
export class FiveDistrictsLayer implements DisasterLayer {
  readonly id = 'shinagawa-five-districts';
  readonly name = '品川区 5大地区境界（品川・大崎・大井・荏原・八潮）';
  readonly category = 'base' as const;
  readonly description =
    '品川区の行政・防災単位である公式5大地区（品川・大崎・大井・荏原・八潮）を色分け表示します。地区をクリックすると含まれる町名・所管地域センター・国勢調査の地区人口・世帯数を確認できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '品川区 5地区区分 / 令和2年国勢調査小地域境界（e-Stat / Geoshape）',
    sourceUrl: 'https://www.city.shinagawa.tokyo.jp/',
    dataNote:
      '品川区公式の5大地区（13地域センター管轄）に基づき、国勢調査の全131町丁目実データから地区人口・世帯数と境界を集計しています。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '地区塗りの不透明度',
      min: 0.1,
      max: 0.75,
      step: 0.05,
      defaultValue: 0.32,
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '5大地区名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = FIVE_DISTRICTS.map((d) => ({
    label: `${d.name}（${d.townBases.slice(0, 3).join('・')}${
      d.townBases.length > 3 ? ' 他' : ''
    }）`,
    color: d.color,
  }));

  private polygonItems: Array<{
    entity: Cesium.Entity;
    color: Cesium.Color;
  }> = [];
  private labelEntities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.chochomokuTopoJson);
    if (!res.ok) {
      throw new Error(`町丁目境界データの取得に失敗しました (HTTP ${res.status})`);
    }
    const topo = (await res.json()) as TopoJsonDoc;
    if (viewer.isDestroyed()) return;

    const decodedArcs = decodeArcs(topo);
    const geometries = Object.values(topo.objects)[0]?.geometries ?? [];

    // 地区ごとの人口・世帯数・重心を集計
    const districtStats = new Map<
      DistrictId,
      {
        pop: number;
        households: number;
        townCount: number;
        sumLon: number;
        sumLat: number;
        ptCount: number;
      }
    >();
    for (const d of FIVE_DISTRICTS) {
      districtStats.set(d.id, {
        pop: 0,
        households: 0,
        townCount: 0,
        sumLon: 0,
        sumLat: 0,
        ptCount: 0,
      });
    }

    const parsedPolys: Array<{
      district: DistrictMeta;
      townName: string;
      rings: Array<Array<[number, number]>>;
    }> = [];

    for (const g of geometries) {
      const props = g.properties ?? {};
      const townName = String(props.S_NAME ?? '').trim();
      if (!townName) continue;

      const district = resolveDistrict(townName);
      const st = districtStats.get(district.id)!;
      st.pop += Number(props.JINKO ?? 0);
      st.households += Number(props.SETAI ?? 0);
      st.townCount += 1;

      const rings: Array<Array<[number, number]>> = [];
      if (g.type === 'Polygon' && Array.isArray(g.arcs)) {
        const outer = (g.arcs as number[][])[0];
        if (outer) rings.push(stitchRing(decodedArcs, outer));
      } else if (g.type === 'MultiPolygon' && Array.isArray(g.arcs)) {
        for (const polyArcs of g.arcs as number[][][]) {
          if (polyArcs[0]) rings.push(stitchRing(decodedArcs, polyArcs[0]));
        }
      }

      for (const ring of rings) {
        for (const [lon, lat] of ring) {
          st.sumLon += lon;
          st.sumLat += lat;
          st.ptCount += 1;
        }
      }

      parsedPolys.push({ district, townName, rings });
    }

    const items: Array<{ entity: Cesium.Entity; color: Cesium.Color }> = [];

    for (const entry of parsedPolys) {
      const { district, townName, rings } = entry;
      const color = Cesium.Color.fromCssColorString(district.color);
      const st = districtStats.get(district.id)!;

      for (const ring of rings) {
        if (ring.length < 3) continue;
        const flat: number[] = [];
        for (const [lon, lat] of ring) {
          flat.push(lon, lat);
        }

        const entity = viewer.entities.add({
          name: `${district.name}（${townName}）`,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
            height: 0.4,
            material: color.withAlpha(0.32),
            outline: false,
          },
          properties: {
            種別: '品川区 5大地区区分',
            地区名: district.name,
            該当町丁目: townName,
            所管地域センター: district.centers,
            含まれる町名: district.townBases.join('・'),
            '地区総人口（R2国勢調査）': `${st.pop.toLocaleString()}人（${st.townCount}町丁目）`,
            '地区総世帯数（R2国勢調査）': `${st.households.toLocaleString()}世帯`,
          },
        });

        items.push({ entity, color });
      }
    }

    const labels: Cesium.Entity[] = [];
    for (const d of FIVE_DISTRICTS) {
      const st = districtStats.get(d.id)!;
      if (st.ptCount === 0) continue;
      const centerLon = st.sumLon / st.ptCount;
      const centerLat = st.sumLat / st.ptCount;

      const labelEntity = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(centerLon, centerLat, 75),
        label: {
          text: `${d.shortName}\n(${st.pop.toLocaleString()}人)`,
          font: '800 14px "BIZ UDPGothic", "Hiragino Sans", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3.5,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString(d.color).withAlpha(
            0.9
          ),
          backgroundPadding: new Cesium.Cartesian2(9, 5),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
      labels.push(labelEntity);
    }

    this.polygonItems = items;
    this.labelEntities = labels;
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.32;
    const showLabels = params.showLabels !== false;

    for (const item of this.polygonItems) {
      if (item.entity.polygon) {
        item.entity.polygon.material = new Cesium.ColorMaterialProperty(
          item.color.withAlpha(opacity)
        );
      }
    }
    for (const lbl of this.labelEntities) {
      lbl.show = showLabels;
    }
    if (!viewer.isDestroyed()) {
      viewer.scene.requestRender();
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const item of this.polygonItems) {
        viewer.entities.remove(item.entity);
      }
      for (const lbl of this.labelEntities) {
        viewer.entities.remove(lbl);
      }
    }
    this.polygonItems = [];
    this.labelEntities = [];
  }
}
