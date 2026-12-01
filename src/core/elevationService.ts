import type { DataReliability } from './types';

export interface ElevationResult {
  elevationMeters: number | null;
  sourceLabel: string;
  reliability: DataReliability;
  hint: string;
}

const GSI_ELEVATION_API =
  'https://cyberjapandata2.gsi.go.jp/general/dem/scripts/getelevation.php';

/**
 * 標高値に応じた簡易防災目安ヒントを生成
 */
function buildElevationHint(elevation: number | null): string {
  if (elevation === null) {
    return '海域または標高データ未整備エリアです。';
  }
  if (elevation < 3.0) {
    return '海抜3m未満の低地・臨海エリア（高潮・洪水時の浸水リスクに特に注意）';
  }
  if (elevation < 8.0) {
    return '海抜3〜8mの低地・河川沿いエリア（豪雨・河川氾濫時の浸水に注意）';
  }
  if (elevation < 18.0) {
    return '海抜8〜18mの中位地形・台地縁辺エリア（斜面付近は土砂災害にも注意）';
  }
  return '海抜18m以上の台地エリア（水害リスクは比較的低い一方、地震・火災に備え）';
}

/**
 * 指定された経度・緯度の海抜標高を取得します。
 * 1. 国土地理院 標高API（公式実データ・1m〜5mメッシュ）を優先取得
 * 2. ネットワーク障害時のみ、品川区の地形傾向（東西勾配）に基づく推定値へフォールバック
 */
export async function fetchElevationAt(
  longitude: number,
  latitude: number,
  signal?: AbortSignal
): Promise<ElevationResult> {
  try {
    const url = `${GSI_ELEVATION_API}?lon=${longitude.toFixed(6)}&lat=${latitude.toFixed(6)}&outtype=JSON`;
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      elevation?: number | string;
      hsrc?: string;
    };

    const raw = data.elevation;
    const parsed =
      typeof raw === 'number'
        ? raw
        : typeof raw === 'string' && raw !== '-----'
          ? Number(raw)
          : NaN;

    if (Number.isNaN(parsed)) {
      return {
        elevationMeters: null,
        sourceLabel: '国土地理院 標高API（海域・データなし）',
        reliability: 'verified',
        hint: buildElevationHint(null),
      };
    }

    const rounded = Math.round(parsed * 10) / 10;
    const hsrc = data.hsrc ? `（${data.hsrc}）` : '';
    return {
      elevationMeters: rounded,
      sourceLabel: `国土地理院 標高API${hsrc}`,
      reliability: 'verified',
      hint: buildElevationHint(rounded),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // オフライン・API到達不可時の簡易フォールバック（品川区は東の臨海部が低地、西の荏原台地が高台）
    const ratio = Math.max(0, Math.min(1, (139.755 - longitude) / 0.055));
    const estimated = Math.round((1.5 + ratio * 26.0) * 10) / 10;
    return {
      elevationMeters: estimated,
      sourceLabel: 'ローカル簡易地形推定（API取得失敗時フォールバック）',
      reliability: 'estimated',
      hint: buildElevationHint(estimated),
    };
  }
}
