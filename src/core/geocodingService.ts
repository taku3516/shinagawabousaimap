import { isWithinShinagawaRoughBounds } from './currentLocationMarker';

export interface GeocodingCandidate {
  title: string;
  longitude: number;
  latitude: number;
  isShinagawa: boolean;
}

interface GsiAddressFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    title?: string;
    addressCode?: string;
  };
}

const GSI_ADDRESS_SEARCH_URL =
  'https://msearch.gsi.go.jp/address-search/AddressSearch';

async function fetchGsiCandidates(
  query: string,
  signal?: AbortSignal
): Promise<GeocodingCandidate[]> {
  const url = `${GSI_ADDRESS_SEARCH_URL}?q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`住所検索APIエラー (HTTP ${res.status})`);
  }
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];

  const results: GeocodingCandidate[] = [];
  for (const item of data as GsiAddressFeature[]) {
    const coords = item.geometry?.coordinates;
    const title = item.properties?.title?.trim();
    if (
      !title ||
      !Array.isArray(coords) ||
      coords.length < 2 ||
      typeof coords[0] !== 'number' ||
      typeof coords[1] !== 'number'
    ) {
      continue;
    }
    const [longitude, latitude] = coords;
    const isShinagawa =
      title.includes('品川区') ||
      item.properties?.addressCode === '13109' ||
      isWithinShinagawaRoughBounds(longitude, latitude);

    results.push({
      title,
      longitude,
      latitude,
      isShinagawa,
    });
  }
  return results;
}

/**
 * 国土地理院 住所検索API（無料・APIキー不要・CORS対応）で住所・地名から緯度経度を検索する
 * 「東京都品川区」を省略した入力でも品川区内の候補が上位に出るよう自動補完・優先ソートする
 */
export async function searchAddressCandidates(
  rawQuery: string,
  signal?: AbortSignal
): Promise<GeocodingCandidate[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  const hasPrefOrWard =
    query.includes('品川区') ||
    query.includes('東京都') ||
    /[都道府県市区町村]/.test(query);

  const primaryPromise = fetchGsiCandidates(query, signal);
  const shinagawaPromise = hasPrefOrWard
    ? Promise.resolve<GeocodingCandidate[]>([])
    : fetchGsiCandidates(`東京都品川区${query}`, signal).catch(() => []);

  const [primary, shinagawaScoped] = await Promise.all([
    primaryPromise,
    shinagawaPromise,
  ]);

  // 重複排除（同一タイトルまたはほぼ同一座標）
  const merged: GeocodingCandidate[] = [];
  const seen = new Set<string>();
  for (const item of [...shinagawaScoped, ...primary]) {
    const key = `${item.title}|${item.longitude.toFixed(5)}|${item.latitude.toFixed(5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  // 品川区内の候補を優先的に上位へ
  merged.sort((a, b) => Number(b.isShinagawa) - Number(a.isShinagawa));

  return merged.slice(0, 6);
}
