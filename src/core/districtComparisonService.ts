import { DATA_SOURCES } from '../config/dataSources';

export interface TownComparisonRow {
  name: string;
  district: string;
  population: number;
  households: number;
  areaHa: number;
  densityPerHa: number;
  totalRank: number | null;
  collapseRank: number | null;
  fireRank: number | null;
  difficultyCoeff: number | null;
  groundType: string;
  extinguishers300m: number;
  nearestRadioMeters: number | null;
  nearestShelterMeters: number | null;
  hiyari300m: number;
  longitude: number;
  latitude: number;
}

export interface FiveDistrictSummary {
  district: string;
  townCount: number;
  totalPopulation: number;
  totalHouseholds: number;
  highRiskTownCount: number; // 総合ランク4以上
  avgTotalRank: number | null;
  avgRadioMeters: number | null;
  avgShelterMeters: number | null;
  totalHiyari: number;
}

export interface DistrictDashboardData {
  districts: FiveDistrictSummary[];
  towns: TownComparisonRow[];
}

const FIVE_DISTRICTS = [
  '品川地区',
  '大崎地区',
  '大井地区',
  '荏原地区',
  '八潮地区',
] as const;

const DISTRICT_BY_BASE: Record<string, string> = {
  北品川: '品川地区',
  東品川: '品川地区',
  南品川: '品川地区',
  西品川: '品川地区',
  広町: '品川地区',
  大崎: '大崎地区',
  上大崎: '大崎地区',
  東五反田: '大崎地区',
  西五反田: '大崎地区',
  大井: '大井地区',
  東大井: '大井地区',
  南大井: '大井地区',
  西大井: '大井地区',
  勝島: '大井地区',
  荏原: '荏原地区',
  小山: '荏原地区',
  小山台: '荏原地区',
  戸越: '荏原地区',
  中延: '荏原地区',
  西中延: '荏原地区',
  東中延: '荏原地区',
  旗の台: '荏原地区',
  平塚: '荏原地区',
  豊町: '荏原地区',
  二葉: '荏原地区',
  八潮: '八潮地区',
  東八潮: '八潮地区',
};

const KANJI_NUM: Record<string, string> = {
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

function normalizeRiskKey(name: string): string {
  return name
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/([一二三四五六七八九])丁目/g, (_, k: string) => `${KANJI_NUM[k] ?? k}丁目`)
    .replace(/\s+/g, '')
    .trim();
}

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

let cachedDashboard: Promise<DistrictDashboardData> | null = null;

export async function loadDistrictDashboardData(): Promise<DistrictDashboardData> {
  if (cachedDashboard) return cachedDashboard;

  cachedDashboard = (async () => {
    const [topoRes, riskRes, ffRes, radioRes, shelterRes, hiyariRes] =
      await Promise.all([
        fetch(DATA_SOURCES.localBoundaries.chochomokuTopoJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.regionalRiskJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.firefightingJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.disasterRadioGeoJson).catch(() => null),
        fetch(DATA_SOURCES.plateau.sheltersGeoJson).catch(() => null),
        fetch(DATA_SOURCES.localBoundaries.hiyariHattoGeoJson).catch(() => null),
      ]);

    const risks: Record<
      string,
      {
        groundType: string;
        totalRank: number;
        collapseRank: number;
        fireRank: number;
        difficultyCoeff: number;
      }
    > = riskRes && riskRes.ok ? await riskRes.json() : {};

    const ff: { extinguishers?: Array<[number, number]> } =
      ffRes && ffRes.ok ? await ffRes.json() : {};
    const extinguishers = ff.extinguishers ?? [];

    const readCoords = async (res: Response | null): Promise<Array<[number, number]>> => {
      if (!res || !res.ok) return [];
      const geo = (await res.json()) as {
        features?: Array<{ geometry?: { type: string; coordinates: [number, number] } }>;
      };
      const pts: Array<[number, number]> = [];
      for (const f of geo.features ?? []) {
        if (f.geometry?.type === 'Point') {
          pts.push(f.geometry.coordinates);
        }
      }
      return pts;
    };

    const [radios, shelters, hiyaris] = await Promise.all([
      readCoords(radioRes),
      readCoords(shelterRes),
      readCoords(hiyariRes),
    ]);

    const towns: TownComparisonRow[] = [];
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
        if (!name || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;

        const base = name.replace(/[一二三四五六七八九０-９0-9]+丁目$/, '');
        const district = DISTRICT_BY_BASE[base] ?? '品川地区';
        const population = Number(p.JINKO ?? 0);
        const households = Number(p.SETAI ?? 0);
        const areaHa = Number(p.AREA ?? 0) / 10000;
        const densityPerHa = areaHa > 0 ? Math.round(population / areaHa) : 0;

        const risk = risks[normalizeRiskKey(name)];

        let extinguishers300m = 0;
        for (const e of extinguishers) {
          if (Math.abs(e[0] - lon) < 0.0045 && Math.abs(e[1] - lat) < 0.0035) {
            if (calcDistM(lon, lat, e[0], e[1]) <= 300) extinguishers300m++;
          }
        }

        let hiyari300m = 0;
        for (const h of hiyaris) {
          if (calcDistM(lon, lat, h[0], h[1]) <= 300) hiyari300m++;
        }

        let nearestRadioMeters: number | null = null;
        for (const r of radios) {
          const d = Math.round(calcDistM(lon, lat, r[0], r[1]));
          if (nearestRadioMeters === null || d < nearestRadioMeters) {
            nearestRadioMeters = d;
          }
        }

        let nearestShelterMeters: number | null = null;
        for (const s of shelters) {
          const d = Math.round(calcDistM(lon, lat, s[0], s[1]));
          if (nearestShelterMeters === null || d < nearestShelterMeters) {
            nearestShelterMeters = d;
          }
        }

        towns.push({
          name,
          district,
          population,
          households,
          areaHa,
          densityPerHa,
          totalRank: risk?.totalRank ?? null,
          collapseRank: risk?.collapseRank ?? null,
          fireRank: risk?.fireRank ?? null,
          difficultyCoeff: risk?.difficultyCoeff ?? null,
          groundType: risk?.groundType ?? '—',
          extinguishers300m,
          nearestRadioMeters,
          nearestShelterMeters,
          hiyari300m,
          longitude: lon,
          latitude: lat,
        });
      }
    }

    const districts: FiveDistrictSummary[] = FIVE_DISTRICTS.map((dist) => {
      const list = towns.filter((t) => t.district === dist);
      const ranked = list.filter((t) => t.totalRank !== null);
      const radiosValid = list.filter((t) => t.nearestRadioMeters !== null);
      const sheltersValid = list.filter((t) => t.nearestShelterMeters !== null);

      return {
        district: dist,
        townCount: list.length,
        totalPopulation: list.reduce((s, t) => s + t.population, 0),
        totalHouseholds: list.reduce((s, t) => s + t.households, 0),
        highRiskTownCount: ranked.filter((t) => (t.totalRank ?? 0) >= 4).length,
        avgTotalRank:
          ranked.length > 0
            ? Number(
                (
                  ranked.reduce((s, t) => s + (t.totalRank ?? 0), 0) /
                  ranked.length
                ).toFixed(2)
              )
            : null,
        avgRadioMeters:
          radiosValid.length > 0
            ? Math.round(
                radiosValid.reduce((s, t) => s + (t.nearestRadioMeters ?? 0), 0) /
                  radiosValid.length
              )
            : null,
        avgShelterMeters:
          sheltersValid.length > 0
            ? Math.round(
                sheltersValid.reduce(
                  (s, t) => s + (t.nearestShelterMeters ?? 0),
                  0
                ) / sheltersValid.length
              )
            : null,
        totalHiyari: list.reduce((s, t) => s + t.hiyari300m, 0),
      };
    });

    return { districts, towns };
  })();

  return cachedDashboard;
}
