import { DATA_SOURCES } from '../config/dataSources';
import { fetchElevationAt } from './elevationService';

export interface NearestShelter {
  name: string;
  kind: string;
  isWide: boolean;
  address: string;
  capacity: string;
  longitude: number;
  latitude: number;
  distanceMeters: number;
  directionLabel: string;
}

export interface RegionalRiskSummary {
  townName: string;
  groundType: string;
  totalRank: number;
  collapseRank: number;
  fireRank: number;
  difficultyCoeff: number;
}

export interface LiquefactionSummary {
  rank: 'high' | 'medium' | 'low';
  label: string;
  pl: number | null;
}

export interface SeismicSummary {
  toshinNanbuMax: number | null;
  taishoKantoMax: number | null;
  nankaiTroughMax: number | null;
}

export interface NearestResource {
  category: 'water' | 'sandbag' | 'medical' | 'secondary_shelter';
  categoryLabel: string;
  name: string;
  detail: string;
  longitude: number;
  latitude: number;
  distanceMeters: number;
  directionLabel: string;
}

export interface SupportProgramRecommendation {
  jurisdiction: '品川区' | '東京都' | '品川区×東京都';
  title: string;
  summary: string;
  reason: string;
  url: string;
}

export interface HazardDiagnosisReport {
  targetLabel: string;
  longitude: number;
  latitude: number;
  townName: string | null;
  elevationMeters: number | null;
  elevationSource: string;
  elevationHint?: string;
  regionalRisk: RegionalRiskSummary | null;
  liquefaction: LiquefactionSummary | null;
  seismic: SeismicSummary | null;
  nearestShelters: NearestShelter[];
  nearestResources: NearestResource[];
  recommendedSupports: SupportProgramRecommendation[];
}

interface BBoxPolygon {
  rings: Array<Array<[number, number]>>;
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

interface TownPolygon extends BBoxPolygon {
  townKey: string;
  townLabel: string;
}

interface LiqMesh extends BBoxPolygon {
  rank: 'high' | 'medium' | 'low';
  pl: number | null;
}

interface SeismicMesh extends BBoxPolygon {
  toshinNanbuMax: number | null;
  taishoKantoMax: number | null;
  nankaiTroughMax: number | null;
}

interface ShelterPoint {
  name: string;
  kind: string;
  isWide: boolean;
  address: string;
  capacity: string;
  longitude: number;
  latitude: number;
}

interface RegionalRiskRaw {
  name: string;
  groundType: string;
  collapseRank: number;
  fireRank: number;
  difficultyCoeff: number;
  totalRank: number;
}

interface ResourcePoint {
  category: NearestResource['category'];
  categoryLabel: string;
  name: string;
  detail: string;
  longitude: number;
  latitude: number;
}

interface CachedDatasets {
  towns: TownPolygon[];
  regionalRisk: Record<string, RegionalRiskRaw>;
  liquefaction: LiqMesh[];
  seismic: SeismicMesh[];
  shelters: ShelterPoint[];
  resources: ResourcePoint[];
}

let cachedPromise: Promise<CachedDatasets> | null = null;

function computeBBox(rings: Array<Array<[number, number]>>): BBoxPolygon {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return { rings, minLon, maxLon, minLat, maxLat };
}

function pointInRing(
  lon: number,
  lat: number,
  ring: Array<[number, number]>
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInBBoxPolygon(
  lon: number,
  lat: number,
  poly: BBoxPolygon
): boolean {
  if (
    lon < poly.minLon ||
    lon > poly.maxLon ||
    lat < poly.minLat ||
    lat > poly.maxLat
  ) {
    return false;
  }
  return poly.rings.some((ring) => pointInRing(lon, lat, ring));
}

function normalizeTownKey(name: string): string {
  const kanjiToNum: Record<string, string> = {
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
    .replace(/[０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/([一二三四五六七八九])丁目/g, (_, k: string) => `${kanjiToNum[k] ?? k}丁目`)
    .replace(/\s+/g, '')
    .trim();
}

/**
 * TopoJSON から町丁目ポリゴン配列を軽量デコード
 */
function decodeChochomokuTopoJson(topo: unknown): TownPolygon[] {
  const obj = topo as {
    transform?: { scale: [number, number]; translate: [number, number] };
    arcs?: number[][][];
    objects?: Record<
      string,
      {
        geometries?: Array<{
          type: string;
          arcs?: unknown;
          properties?: Record<string, unknown>;
        }>;
      }
    >;
  };

  if (!obj.arcs || !obj.objects) return [];

  const decodedArcs: Array<Array<[number, number]>> = obj.transform
    ? (() => {
        const { scale, translate } = obj.transform!;
        return obj.arcs!.map((arc) => {
          let x = 0;
          let y = 0;
          return arc.map((pt) => {
            x += pt[0];
            y += pt[1];
            return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
          });
        });
      })()
    : obj.arcs.map((arc) =>
        arc.map((pt) => [pt[0], pt[1]] as [number, number])
      );

  const buildRing = (arcIndices: number[]): Array<[number, number]> => {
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
  };

  const firstObj = Object.values(obj.objects)[0];
  const geometries = firstObj?.geometries ?? [];
  const result: TownPolygon[] = [];

  for (const g of geometries) {
    const props = g.properties ?? {};
    const rawName = String(props.S_NAME ?? props.MOJI ?? '').trim();
    if (!rawName) continue;

    const rings: Array<Array<[number, number]>> = [];
    if (g.type === 'Polygon' && Array.isArray(g.arcs)) {
      const outer = (g.arcs as number[][])[0];
      if (outer) rings.push(buildRing(outer));
    } else if (g.type === 'MultiPolygon' && Array.isArray(g.arcs)) {
      for (const polyArcs of g.arcs as number[][][]) {
        if (polyArcs[0]) rings.push(buildRing(polyArcs[0]));
      }
    }
    if (rings.length === 0) continue;

    result.push({
      ...computeBBox(rings),
      townKey: normalizeTownKey(rawName),
      townLabel: rawName,
    });
  }

  return result;
}

async function loadAllDatasets(): Promise<CachedDatasets> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const [
      topoRes,
      riskRes,
      liqRes,
      seisRes,
      shelterRes,
      waterRes,
      tankRes,
      sandbagRes,
      medicalRes,
      secondaryRes,
    ] = await Promise.all([
      fetch(DATA_SOURCES.localBoundaries.chochomokuTopoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.regionalRiskJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.liquefaction250mGeoJson).catch(
        () => null
      ),
      fetch(DATA_SOURCES.localBoundaries.seismicIntensityGeoJson).catch(
        () => null
      ),
      fetch(DATA_SOURCES.plateau.sheltersGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.waterStationsGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.emergencyWaterTanksGeoJson).catch(
        () => null
      ),
      fetch(DATA_SOURCES.localBoundaries.sandbagsGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.medicalAidGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.secondarySheltersGeoJson).catch(
        () => null
      ),
    ]);

    const towns =
      topoRes && topoRes.ok
        ? decodeChochomokuTopoJson(await topoRes.json())
        : [];

    const regionalRisk: Record<string, RegionalRiskRaw> =
      riskRes && riskRes.ok
        ? ((await riskRes.json()) as Record<string, RegionalRiskRaw>)
        : {};

    const liquefaction: LiqMesh[] = [];
    if (liqRes && liqRes.ok) {
      const geo = (await liqRes.json()) as {
        features?: Array<{
          properties?: { rank?: string; pl?: number | null };
          geometry?: { type: string; coordinates: number[][][] };
        }>;
      };
      for (const f of geo.features ?? []) {
        if (f.geometry?.type !== 'Polygon') continue;
        const ring = f.geometry.coordinates[0]?.map(
          (c) => [c[0], c[1]] as [number, number]
        );
        if (!ring || ring.length < 3) continue;
        const rank =
          f.properties?.rank === 'high' || f.properties?.rank === 'medium'
            ? f.properties.rank
            : 'low';
        liquefaction.push({
          ...computeBBox([ring]),
          rank,
          pl: typeof f.properties?.pl === 'number' ? f.properties.pl : null,
        });
      }
    }

    const seismic: SeismicMesh[] = [];
    if (seisRes && seisRes.ok) {
      const geo = (await seisRes.json()) as {
        features?: Array<{
          properties?: {
            toshin_nanbu_max?: number | null;
            taisho_kanto_max?: number | null;
            nankai_trough_max?: number | null;
          };
          geometry?: { type: string; coordinates: number[][][] };
        }>;
      };
      for (const f of geo.features ?? []) {
        if (f.geometry?.type !== 'Polygon') continue;
        const ring = f.geometry.coordinates[0]?.map(
          (c) => [c[0], c[1]] as [number, number]
        );
        if (!ring || ring.length < 3) continue;
        seismic.push({
          ...computeBBox([ring]),
          toshinNanbuMax:
            typeof f.properties?.toshin_nanbu_max === 'number'
              ? f.properties.toshin_nanbu_max
              : null,
          taishoKantoMax:
            typeof f.properties?.taisho_kanto_max === 'number'
              ? f.properties.taisho_kanto_max
              : null,
          nankaiTroughMax:
            typeof f.properties?.nankai_trough_max === 'number'
              ? f.properties.nankai_trough_max
              : null,
        });
      }
    }

    const shelters: ShelterPoint[] = [];
    if (shelterRes && shelterRes.ok) {
      const geo = (await shelterRes.json()) as {
        features?: Array<{
          geometry?: { type: string; coordinates: [number, number] };
          properties?: Record<string, unknown>;
        }>;
      };
      for (const f of geo.features ?? []) {
        if (f.geometry?.type !== 'Point') continue;
        const [longitude, latitude] = f.geometry.coordinates;
        const props = f.properties ?? {};
        const name = String(props['名称'] || '').trim();
        if (!name) continue;
        const kind = String(props['施設の種類'] || '避難所');
        const capacity = props['収容人数']
          ? `${Number(props['収容人数']).toLocaleString()}人`
          : '情報なし';
        shelters.push({
          name,
          kind,
          isWide: kind.includes('広域'),
          address: String(props['住所'] || '東京都品川区'),
          capacity,
          longitude,
          latitude,
        });
      }
    }

    const resources: ResourcePoint[] = [];
    const appendPointGeoJson = async (
      res: Response | null,
      category: ResourcePoint['category'],
      categoryLabel: string,
      detailGetter: (p: Record<string, unknown>) => string
    ) => {
      if (!res || !res.ok) return;
      const geo = (await res.json()) as {
        features?: Array<{
          geometry?: { type: string; coordinates: [number, number] };
          properties?: Record<string, unknown>;
        }>;
      };
      for (const f of geo.features ?? []) {
        if (f.geometry?.type !== 'Point') continue;
        const [longitude, latitude] = f.geometry.coordinates;
        const props = f.properties ?? {};
        const name = String(props['名称'] || '').trim();
        if (!name) continue;
        resources.push({
          category,
          categoryLabel,
          name,
          detail: detailGetter(props),
          longitude,
          latitude,
        });
      }
    };

    await Promise.all([
      appendPointGeoJson(waterRes, 'water', '災害時給水拠点（都・区）', (p) =>
        String(p['確保水量'] ? `都水道局・確保水量 ${p['確保水量']}` : p['種別'] || '')
      ),
      appendPointGeoJson(tankRes, 'water', '災害時給水拠点（都・区）', (p) =>
        String(p['貯水容量'] ? `品川区 応急給水槽 ${p['貯水容量']}` : '品川区 応急給水槽')
      ),
      appendPointGeoJson(sandbagRes, 'sandbag', '水防用土のう置場', (p) =>
        String(p['設置個数表示'] ? `設置 ${p['設置個数表示']}` : '')
      ),
      appendPointGeoJson(medicalRes, 'medical', '医療救護所', (p) =>
        String(p['救護所区分'] || '')
      ),
      appendPointGeoJson(
        secondaryRes,
        'secondary_shelter',
        '二次避難所（福祉）',
        () => '要配慮者向け'
      ),
    ]);

    return { towns, regionalRisk, liquefaction, seismic, shelters, resources };
  })();

  return cachedPromise;
}

/** 2点間の直線距離（m）をハバーシン公式で計算 */
function calcDistanceMeters(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** 8方位ラベルを返す */
function calcDirectionLabel(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): string {
  const dx = (lon2 - lon1) * Math.cos(((lat1 + lat2) * Math.PI) / 360);
  const dy = lat2 - lat1;
  const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
  const normalized = (angle + 360) % 360;
  const dirs = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  return dirs[Math.round(normalized / 45) % 8];
}

export function formatSeismicClass(val: number | null): string {
  if (val === null) return 'データ外';
  if (val >= 6.5) return `震度7（${val.toFixed(1)}）`;
  if (val >= 6.0) return `震度6強（${val.toFixed(1)}）`;
  if (val >= 5.5) return `震度6弱（${val.toFixed(1)}）`;
  if (val >= 5.0) return `震度5強（${val.toFixed(1)}）`;
  if (val >= 4.5) return `震度5弱（${val.toFixed(1)}）`;
  return `震度4以下（${val.toFixed(1)}）`;
}

/**
 * 指定座標の総合防災カルテを公式データから横断生成する
 */
export async function diagnoseHazardAt(
  longitude: number,
  latitude: number,
  targetLabel: string,
  signal?: AbortSignal
): Promise<HazardDiagnosisReport> {
  const [datasets, elev] = await Promise.all([
    loadAllDatasets(),
    fetchElevationAt(longitude, latitude, signal).catch(() => ({
      elevationMeters: null,
      sourceLabel: '標高取得エラー',
      reliability: 'verified' as const,
      hint: undefined,
    })),
  ]);

  // 1) 町丁目＆地域危険度
  const matchedTown = datasets.towns.find((t) =>
    pointInBBoxPolygon(longitude, latitude, t)
  );
  let regionalRisk: RegionalRiskSummary | null = null;
  if (matchedTown) {
    const risk = datasets.regionalRisk[matchedTown.townKey];
    if (risk) {
      regionalRisk = {
        townName: risk.name,
        groundType: risk.groundType,
        totalRank: risk.totalRank,
        collapseRank: risk.collapseRank,
        fireRank: risk.fireRank,
        difficultyCoeff: risk.difficultyCoeff,
      };
    }
  }

  // 2) 液状化リスク（令和7年度版 250mメッシュ）
  const matchedLiq = datasets.liquefaction.find((m) =>
    pointInBBoxPolygon(longitude, latitude, m)
  );
  const liquefaction: LiquefactionSummary | null = matchedLiq
    ? {
        rank: matchedLiq.rank,
        label:
          matchedLiq.rank === 'high'
            ? '液状化の可能性が高い地域'
            : matchedLiq.rank === 'medium'
            ? '液状化の可能性がある地域'
            : '液状化の可能性が低い地域',
        pl: matchedLiq.pl,
      }
    : null;

  // 3) 想定震度（首都直下地震 3シナリオ）
  const matchedSeis = datasets.seismic.find((m) =>
    pointInBBoxPolygon(longitude, latitude, m)
  );
  const seismic: SeismicSummary | null = matchedSeis
    ? {
        toshinNanbuMax: matchedSeis.toshinNanbuMax,
        taishoKantoMax: matchedSeis.taishoKantoMax,
        nankaiTroughMax: matchedSeis.nankaiTroughMax,
      }
    : null;

  // 4) 最寄り避難所 TOP 3
  const nearestShelters: NearestShelter[] = datasets.shelters
    .map((s) => ({
      ...s,
      distanceMeters: Math.round(
        calcDistanceMeters(longitude, latitude, s.longitude, s.latitude)
      ),
      directionLabel: calcDirectionLabel(
        longitude,
        latitude,
        s.longitude,
        s.latitude
      ),
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 3);

  // 5) 最寄り防災リソース（給水・土のう・医療救護所・二次避難所）各1件
  const categories: NearestResource['category'][] = [
    'water',
    'sandbag',
    'medical',
    'secondary_shelter',
  ];
  const nearestResources: NearestResource[] = [];
  for (const cat of categories) {
    const candidates = datasets.resources
      .filter((r) => r.category === cat)
      .map((r) => ({
        ...r,
        distanceMeters: Math.round(
          calcDistanceMeters(longitude, latitude, r.longitude, r.latitude)
        ),
        directionLabel: calcDirectionLabel(
          longitude,
          latitude,
          r.longitude,
          r.latitude
        ),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
    if (candidates[0]) {
      nearestResources.push(candidates[0]);
    }
  }

  // 6) 品川区×東京都 公式防災支援制度・助成金ナビ（地点リスクに連動・最新公式情報）
  const recommendedSupports: SupportProgramRecommendation[] = [];

  recommendedSupports.push({
    jurisdiction: '品川区',
    title: '感震ブレーカー設置費用の一部補助（区内全域対象）',
    summary:
      '分電盤タイプは費用の5/6（上限8万円・高齢者/障害者等世帯は7/8・上限10万円）、アース付コンセント型は全額（上限3万円）を補助。※事前申請要・都/国上乗せあり。',
    reason:
      regionalRisk && regionalRisk.fireRank >= 3
        ? `この地域は火災危険度ランク${regionalRisk.fireRank}/5のため、通電火災対策の優先度が特に高い地域です。`
        : '大地震後の停電復旧時に起きる通電火災を防ぐため、区内全域の既設住宅で利用できます。',
    url: 'https://www.city.shinagawa.tokyo.jp/PC/bosai/bosai-shien/hogo/1003393.html',
  });

  if (regionalRisk && (regionalRisk.fireRank >= 3 || regionalRisk.totalRank >= 3)) {
    recommendedSupports.push({
      jurisdiction: '品川区×東京都',
      title: '不燃化特区支援制度（解体除却・建替え・引越し助成／税減免）',
      summary:
        '重点整備地域における老朽建築物の解体除却・耐火建築物建替え・転居費用助成、弁護士/建築士等の無料派遣、固定資産税・都市計画税減免を実施（窓口：木密整備推進課 03-5742-6925）。',
      reason: `総合危険度ランク${regionalRisk.totalRank}/5（倒壊${regionalRisk.collapseRank}・火災${regionalRisk.fireRank}）の地域のため、不燃化特区・耐震化支援の該当確認をおすすめします。`,
      url: 'https://www.city.shinagawa.tokyo.jp/kankyo/kankyo-toshiseibi/kankyo-toshiseibi-shien/kankyo-toshiseibi-shien-funenkatoru/1004406.html',
    });
  }

  recommendedSupports.push({
    jurisdiction: '品川区×東京都',
    title: '東京とどまるマンション（都）× 家具転倒防止・マンション防災支援（区）',
    summary:
      '東京都の防災資器材・非常用電源・止水板等導入補助（とどまるマンション）と、品川区の家具類転倒等対策器具助成（一般1/2上限5,000円／高齢者・障害者等購入取付助成）・しながわ防災学校を活用できます。',
    reason:
      liquefaction?.rank === 'high' || liquefaction?.rank === 'medium'
        ? '液状化による上下水道管破損・断水リスクに備え、マンションでの携帯トイレ備蓄と排水管確認ルールの整備が重要です。'
        : '品川区民の約8割が集合住宅居住のため、在宅避難に向けた備蓄・管理組合の防災組織化に活用できます。',
    url: 'https://www.mansion-tokyo.metro.tokyo.lg.jp/',
  });

  if (
    (elev.elevationMeters !== null && elev.elevationMeters < 5) ||
    liquefaction?.rank === 'high'
  ) {
    recommendedSupports.push({
      jurisdiction: '品川区',
      title: '止水板設置等助成（個人上限100万円・法人上限150万円）＆ 土のう置場',
      summary:
        '浸水防止用の止水板設置工事費を個人4/5（上限100万円）・法人/管理組合3/5（上限150万円）で助成（※着工前事前申請必須）。豪雨時は区内54カ所の土のう置場も利用可能。',
      reason:
        elev.elevationMeters !== null && elev.elevationMeters < 5
          ? `海抜 ${elev.elevationMeters.toFixed(1)}m の低地エリアのため、事前の浸水対策（止水板助成・土のう置場確認）が有効です。`
          : '液状化・水害リスクが高いエリアのため、1階や電気室の浸水対策・非常用品の確保が重要です。',
      url: 'https://www.city.shinagawa.tokyo.jp/PC/kankyo/gesuidou/shisui/1010647.html',
    });
  }

  return {
    targetLabel,
    longitude,
    latitude,
    townName: matchedTown?.townLabel ?? null,
    elevationMeters: elev.elevationMeters,
    elevationSource: elev.sourceLabel,
    elevationHint: elev.hint,
    regionalRisk,
    liquefaction,
    seismic,
    nearestShelters,
    nearestResources,
    recommendedSupports,
  };
}
