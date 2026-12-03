import { DATA_SOURCES } from '../config/dataSources';

export interface ReunionPoint {
  label: string;
  longitude: number;
  latitude: number;
  detail?: string;
}

export interface FamilyReunionPlan {
  homeTown: string;
  workplace: ReunionPoint;
  schoolDistrict: {
    elementary: string;
    juniorHigh: string;
  } | null;
  distanceHomeToWorkMeters: number;
  estimatedWalkMinutes: number;
  shouldStayAtWorkplaceFirst: boolean;
  nearestTempStay: { name: string; distanceMeters: number; detail: string } | null;
  nearestKitakuStation: { name: string; distanceMeters: number; detail: string } | null;
  nearestWifiNearWork: { name: string; distanceMeters: number } | null;
  reunionShelter: {
    name: string;
    address: string;
    distanceFromHomeMeters: number;
    longitude: number;
    latitude: number;
  } | null;
  nearestToilet: { name: string; distanceMeters: number; detail: string } | null;
}

/** 品川区内の主要通勤・通学ハブ（公式駅座標） */
export const SHINAGAWA_WORKPLACE_PRESETS: ReunionPoint[] = [
  { label: '大崎駅（オフィス街・ゲートシティ周辺）', longitude: 139.7284, latitude: 35.6197 },
  { label: '五反田駅（TOC・目黒川周辺）', longitude: 139.7235, latitude: 35.6264 },
  { label: '大井町駅（品川区役所・駅前エリア）', longitude: 139.7347, latitude: 35.6063 },
  { label: '天王洲アイル駅（臨海オフィス街）', longitude: 139.7501, latitude: 35.6223 },
  { label: '品川駅（北品川・高輪/港南口）', longitude: 139.7387, latitude: 35.6285 },
  { label: '目黒駅（上大崎エリア）', longitude: 139.7158, latitude: 35.6339 },
  { label: '武蔵小山駅（荏原・小山エリア）', longitude: 139.7045, latitude: 35.6203 },
  { label: '旗の台駅（昭和大学・荏原エリア）', longitude: 139.7026, latitude: 35.6052 },
  { label: '品川シーサイド駅（東品川臨海部）', longitude: 139.7498, latitude: 35.6097 },
];

interface CachedReunionData {
  towns: Array<{ name: string; longitude: number; latitude: number }>;
  schoolDistricts: Record<string, { elementary?: string; juniorHigh?: string }>;
  tempStays: Array<{ name: string; detail: string; lon: number; lat: number }>;
  kitakuStations: Array<{ name: string; detail: string; lon: number; lat: number }>;
  wifis: Array<{ name: string; lon: number; lat: number }>;
  shelters: Array<{ name: string; address: string; lon: number; lat: number }>;
  toilets: Array<{ name: string; detail: string; lon: number; lat: number }>;
}

let cachedPromise: Promise<CachedReunionData> | null = null;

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

function normalizeTownKey(name: string): string {
  const map: Record<string, string> = {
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
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/([一二三四五六七八九])丁目/g, (_, k: string) => `${map[k] ?? k}丁目`)
    .replace(/\s+/g, '')
    .trim();
}

export async function loadReunionDatasets(): Promise<CachedReunionData> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    const [topoRes, schoolRes, tempRes, kitakuRes, wifiRes, shelterRes, toiletRes] =
      await Promise.all([
        fetch(DATA_SOURCES.localBoundaries.chochomokuTopoJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.schoolDistrictsJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.tempStayGeoJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.kitakuSupportJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.wifiGeoJson).catch(() => null),
        fetch(DATA_SOURCES.plateau.sheltersGeoJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.barrierFreeToiletsGeoJson).catch(() => null),
      ]);

    const towns: CachedReunionData['towns'] = [];
    if (topoRes && topoRes.ok) {
      const topo = (await topoRes.json()) as {
        objects: Record<string, { geometries?: Array<{ properties?: Record<string, unknown> }> }>;
      };
      const geoms = Object.values(topo.objects)[0]?.geometries ?? [];
      for (const g of geoms) {
        const p = g.properties ?? {};
        const name = String(p.S_NAME ?? '').trim();
        const lon = Number(p.X_CODE);
        const lat = Number(p.Y_CODE);
        if (name && Number.isFinite(lon) && Number.isFinite(lat)) {
          towns.push({ name, longitude: lon, latitude: lat });
        }
      }
      towns.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    }

    const schoolDistricts: CachedReunionData['schoolDistricts'] = {};
    if (schoolRes && schoolRes.ok) {
      const raw = (await schoolRes.json()) as Record<
        string,
        { elementary?: string; juniorHigh?: string; 小学校?: string; 中学校?: string }
      >;
      for (const [k, v] of Object.entries(raw)) {
        schoolDistricts[normalizeTownKey(k)] = {
          elementary: v.elementary ?? v['小学校'] ?? '',
          juniorHigh: v.juniorHigh ?? v['中学校'] ?? '',
        };
      }
    }

    const readGeoPoints = async (
      res: Response | null,
      detailFn: (p: Record<string, unknown>) => string
    ) => {
      const out: Array<{ name: string; detail: string; lon: number; lat: number }> = [];
      if (!res || !res.ok) return out;
      const geo = (await res.json()) as {
        features?: Array<{
          geometry?: { type: string; coordinates: [number, number] };
          properties?: Record<string, unknown>;
        }>;
      };
      for (const f of geo.features ?? []) {
        if (f.geometry?.type !== 'Point') continue;
        const [lon, lat] = f.geometry.coordinates;
        const p = f.properties ?? {};
        const name = String(p['名称'] || '').trim();
        if (!name) continue;
        out.push({ name, detail: detailFn(p), lon, lat });
      }
      return out;
    };

    const [tempStays, wifisRaw, sheltersRaw, toilets] = await Promise.all([
      readGeoPoints(tempRes, (p) => String(p['所在地'] || p['収容目安'] || '')),
      readGeoPoints(wifiRes, () => ''),
      readGeoPoints(shelterRes, (p) => String(p['住所'] || '東京都品川区')),
      readGeoPoints(toiletRes, (p) => String(p['対応設備'] || '車いす対応')),
    ]);

    const kitakuStations: CachedReunionData['kitakuStations'] = [];
    if (kitakuRes && kitakuRes.ok) {
      const data = (await kitakuRes.json()) as {
        stations?: Array<{ name?: string; category?: string; lon?: number; lat?: number }>;
      };
      for (const s of data.stations ?? []) {
        if (s.name && typeof s.lon === 'number' && typeof s.lat === 'number') {
          kitakuStations.push({
            name: s.name,
            detail: s.category || '帰宅支援ステーション',
            lon: s.lon,
            lat: s.lat,
          });
        }
      }
    }

    return {
      towns,
      schoolDistricts,
      tempStays,
      kitakuStations,
      wifis: wifisRaw.map((w) => ({ name: w.name, lon: w.lon, lat: w.lat })),
      shelters: sheltersRaw.map((s) => ({
        name: s.name,
        address: s.detail,
        lon: s.lon,
        lat: s.lat,
      })),
      toilets,
    };
  })();

  return cachedPromise;
}

export async function simulateFamilyReunion(
  homeTownName: string,
  workplace: ReunionPoint
): Promise<FamilyReunionPlan | null> {
  const ds = await loadReunionDatasets();
  const home = ds.towns.find((t) => t.name === homeTownName) ?? ds.towns[0];
  if (!home) return null;

  const distM = Math.round(
    calcDistM(home.longitude, home.latitude, workplace.longitude, workplace.latitude)
  );
  // 災害時徒歩ペース（瓦礫・混雑考慮で約3.2km/h = 約53m/分、迂回係数1.3倍）
  const estimatedWalkMinutes = Math.max(5, Math.round((distM * 1.3) / 53));
  const shouldStayAtWorkplaceFirst = distM >= 2500;

  const pickNearest = <T extends { lon: number; lat: number }>(
    list: T[],
    lon: number,
    lat: number
  ): (T & { distanceMeters: number }) | null => {
    let best: (T & { distanceMeters: number }) | null = null;
    for (const item of list) {
      const d = Math.round(calcDistM(lon, lat, item.lon, item.lat));
      if (!best || d < best.distanceMeters) {
        best = { ...item, distanceMeters: d };
      }
    }
    return best;
  };

  const nearTemp = pickNearest(ds.tempStays, workplace.longitude, workplace.latitude);
  const nearKitaku = pickNearest(ds.kitakuStations, workplace.longitude, workplace.latitude);
  const nearWifi = pickNearest(ds.wifis, workplace.longitude, workplace.latitude);
  const nearShelter = pickNearest(ds.shelters, home.longitude, home.latitude);
  const nearToilet = pickNearest(ds.toilets, home.longitude, home.latitude);

  const sd = ds.schoolDistricts[normalizeTownKey(home.name)];

  return {
    homeTown: home.name,
    workplace,
    schoolDistrict:
      sd && (sd.elementary || sd.juniorHigh)
        ? {
            elementary: sd.elementary || '品川区公式通学区域ページ参照',
            juniorHigh: sd.juniorHigh || '品川区公式通学区域ページ参照',
          }
        : null,
    distanceHomeToWorkMeters: distM,
    estimatedWalkMinutes,
    shouldStayAtWorkplaceFirst,
    nearestTempStay: nearTemp
      ? {
          name: nearTemp.name,
          distanceMeters: nearTemp.distanceMeters,
          detail: nearTemp.detail,
        }
      : null,
    nearestKitakuStation: nearKitaku
      ? {
          name: nearKitaku.name,
          distanceMeters: nearKitaku.distanceMeters,
          detail: nearKitaku.detail,
        }
      : null,
    nearestWifiNearWork: nearWifi
      ? { name: nearWifi.name, distanceMeters: nearWifi.distanceMeters }
      : null,
    reunionShelter: nearShelter
      ? {
          name: nearShelter.name,
          address: nearShelter.address,
          distanceFromHomeMeters: nearShelter.distanceMeters,
          longitude: nearShelter.lon,
          latitude: nearShelter.lat,
        }
      : null,
    nearestToilet: nearToilet
      ? {
          name: nearToilet.name,
          distanceMeters: nearToilet.distanceMeters,
          detail: nearToilet.detail,
        }
      : null,
  };
}
