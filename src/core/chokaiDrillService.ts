import { DATA_SOURCES } from '../config/dataSources';
import type { ChokaiRecord } from '../components/Sidebar/ChokaiDirectoryPanel';

export interface ChokaiDrillSummary {
  chokai: ChokaiRecord;
  radiusMeters: number;
  extinguisherCount: number;
  hydrantCount: number;
  cisternCount: number;
  nearestRadio: { name: string; distanceMeters: number; mayBeHardToHear: boolean } | null;
  nearestSandbag: { name: string; distanceMeters: number; detail: string } | null;
  nearestWater: { name: string; distanceMeters: number; detail: string } | null;
  nearestMedical: { name: string; distanceMeters: number; detail: string } | null;
  nearestToilet: { name: string; distanceMeters: number; detail: string } | null;
}

interface FirefightingCompact {
  cisterns?: Array<[number, number, string?]>;
  hydrants?: Array<[number, number, string?]>;
  extinguishers?: Array<[number, number, string?]>;
}

interface GeoPt {
  name: string;
  detail: string;
  lon: number;
  lat: number;
}

interface CachedDrillDatasets {
  firefighting: FirefightingCompact;
  radios: GeoPt[];
  sandbags: GeoPt[];
  waters: GeoPt[];
  medicals: GeoPt[];
  toilets: GeoPt[];
}

let cachedPromise: Promise<CachedDrillDatasets> | null = null;

function calcDistM(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function readGeoPts(
  res: Response | null,
  detailFn: (p: Record<string, unknown>) => string
): Promise<GeoPt[]> {
  if (!res || !res.ok) return [];
  const geo = (await res.json()) as {
    features?: Array<{
      geometry?: { type: string; coordinates: [number, number] };
      properties?: Record<string, unknown>;
    }>;
  };
  const list: GeoPt[] = [];
  for (const f of geo.features ?? []) {
    if (f.geometry?.type !== 'Point') continue;
    const [lon, lat] = f.geometry.coordinates;
    const p = f.properties ?? {};
    const name = String(p['名称'] || p['設置場所'] || '施設').trim();
    list.push({ name, detail: detailFn(p), lon, lat });
  }
  return list;
}

async function loadDrillDatasets(): Promise<CachedDrillDatasets> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    const [ffRes, radioRes, sbRes, wRes, medRes, wcRes] = await Promise.all([
      fetch(DATA_SOURCES.localBoundaries.firefightingJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.disasterRadioGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.sandbagsGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.waterStationsGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.medicalAidGeoJson).catch(() => null),
      fetch(DATA_SOURCES.localBoundaries.barrierFreeToiletsGeoJson).catch(() => null),
    ]);

    const firefighting: FirefightingCompact =
      ffRes && ffRes.ok ? ((await ffRes.json()) as FirefightingCompact) : {};

    const [radios, sandbags, waters, medicals, toilets] = await Promise.all([
      readGeoPts(radioRes, (p) => String(p['所在地'] || '')),
      readGeoPts(sbRes, (p) => String(p['設置個数表示'] ? `設置 ${p['設置個数表示']}` : '')),
      readGeoPts(wRes, (p) => String(p['確保水量'] ? `確保水量 ${p['確保水量']}` : '')),
      readGeoPts(medRes, (p) => String(p['救護所区分'] || '')),
      readGeoPts(wcRes, (p) => String(p['対応設備'] || '車いす対応')),
    ]);

    return { firefighting, radios, sandbags, waters, medicals, toilets };
  })();

  return cachedPromise;
}

function findNearest(
  list: GeoPt[],
  lon: number,
  lat: number
): { name: string; distanceMeters: number; detail: string } | null {
  let best: { name: string; distanceMeters: number; detail: string } | null = null;
  for (const pt of list) {
    const d = Math.round(calcDistM(lon, lat, pt.lon, pt.lat));
    if (!best || d < best.distanceMeters) {
      best = { name: pt.name, distanceMeters: d, detail: pt.detail };
    }
  }
  return best;
}

function countWithinRadius(
  coords: Array<[number, number, string?]> | undefined,
  lon: number,
  lat: number,
  radiusMeters: number
): number {
  if (!coords) return 0;
  let count = 0;
  for (const c of coords) {
    if (calcDistM(lon, lat, c[0], c[1]) <= radiusMeters) {
      count++;
    }
  }
  return count;
}

export async function buildChokaiDrillSummary(
  chokai: ChokaiRecord,
  radiusMeters = 350
): Promise<ChokaiDrillSummary> {
  const ds = await loadDrillDatasets();

  const extinguisherCount = countWithinRadius(
    ds.firefighting.extinguishers,
    chokai.longitude,
    chokai.latitude,
    radiusMeters
  );
  const hydrantCount = countWithinRadius(
    ds.firefighting.hydrants,
    chokai.longitude,
    chokai.latitude,
    radiusMeters
  );
  const cisternCount = countWithinRadius(
    ds.firefighting.cisterns,
    chokai.longitude,
    chokai.latitude,
    radiusMeters
  );

  const radio = findNearest(ds.radios, chokai.longitude, chokai.latitude);

  return {
    chokai,
    radiusMeters,
    extinguisherCount,
    hydrantCount,
    cisternCount,
    nearestRadio: radio
      ? {
          name: radio.name,
          distanceMeters: radio.distanceMeters,
          mayBeHardToHear: radio.distanceMeters >= 280,
        }
      : null,
    nearestSandbag: findNearest(ds.sandbags, chokai.longitude, chokai.latitude),
    nearestWater: findNearest(ds.waters, chokai.longitude, chokai.latitude),
    nearestMedical: findNearest(ds.medicals, chokai.longitude, chokai.latitude),
    nearestToilet: findNearest(ds.toilets, chokai.longitude, chokai.latitude),
  };
}
