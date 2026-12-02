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

interface CachedDatasets {
  towns: TownPolygon[];
  regionalRisk: Record<string, RegionalRiskRaw>;
  liquefaction: LiqMesh[];
  seismic: SeismicMesh[];
  shelters: ShelterPoint[];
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
    const [topoRes, riskRes, liqRes, seisRes, shelterRes] = await Promise.all([
      fetch(DATA_SOURCES.localBoundaries.chochomokuTopoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.regionalRiskJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.liquefaction250mGeoJson).catch(
        () => null
      ),
      fetch(DATA_SOURCES.localBoundaries.seismicIntensityGeoJson).catch(
        () => null
      ),
      fetch(DATA_SOURCES.plateau.sheltersGeoJson).catch(() => null),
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

    return { towns, regionalRisk, liquefaction, seismic, shelters };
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
  };
}
