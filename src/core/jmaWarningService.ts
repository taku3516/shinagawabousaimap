/**
 * 気象庁公式 防災情報 JSON（東京地方 130000 → 品川区 1310900）
 * APIキー不要・CORS許可（Access-Control-Allow-Origin: *）
 */

export type JmaAlertSeverity = 'none' | 'advisory' | 'warning' | 'emergency';

export interface JmaActiveWarning {
  code: string;
  label: string;
  severity: JmaAlertSeverity;
  status: string;
}

export interface ShinagawaJmaAlertState {
  reportDatetime: string;
  highestSeverity: JmaAlertSeverity;
  items: JmaActiveWarning[];
  officialUrl: string;
}

const JMA_WARNING_CODE_MAP: Record<
  string,
  { label: string; severity: JmaAlertSeverity }
> = {
  '02': { label: '暴風雪警報', severity: 'warning' },
  '03': { label: '大雨警報', severity: 'warning' },
  '04': { label: '洪水警報', severity: 'warning' },
  '05': { label: '暴風警報', severity: 'warning' },
  '06': { label: '大雪警報', severity: 'warning' },
  '07': { label: '波浪警報', severity: 'warning' },
  '08': { label: '高潮警報', severity: 'warning' },
  '10': { label: '大雨注意報', severity: 'advisory' },
  '12': { label: '大雪注意報', severity: 'advisory' },
  '13': { label: '風雪注意報', severity: 'advisory' },
  '14': { label: '雷注意報', severity: 'advisory' },
  '15': { label: '強風注意報', severity: 'advisory' },
  '16': { label: '波浪注意報', severity: 'advisory' },
  '17': { label: '融雪注意報', severity: 'advisory' },
  '18': { label: '洪水注意報', severity: 'advisory' },
  '19': { label: '高潮注意報', severity: 'advisory' },
  '20': { label: '濃霧注意報', severity: 'advisory' },
  '21': { label: '乾燥注意報', severity: 'advisory' },
  '22': { label: 'なだれ注意報', severity: 'advisory' },
  '23': { label: '低温注意報', severity: 'advisory' },
  '24': { label: '霜注意報', severity: 'advisory' },
  '25': { label: '着氷注意報', severity: 'advisory' },
  '26': { label: '着雪注意報', severity: 'advisory' },
  '32': { label: '暴風雪特別警報', severity: 'emergency' },
  '33': { label: '大雨特別警報', severity: 'emergency' },
  '35': { label: '暴風特別警報', severity: 'emergency' },
  '36': { label: '大雪特別警報', severity: 'emergency' },
  '37': { label: '波浪特別警報', severity: 'emergency' },
  '38': { label: '高潮特別警報', severity: 'emergency' },
};

const SEVERITY_ORDER: Record<JmaAlertSeverity, number> = {
  none: 0,
  advisory: 1,
  warning: 2,
  emergency: 3,
};

const JMA_TOKYO_WARNING_URL =
  'https://www.jma.go.jp/bosai/warning/data/warning/130000.json';
const JMA_SHINAGAWA_PAGE_URL =
  'https://www.jma.go.jp/bosai/warning/#area_type=class20s&area_code=1310900';

export async function fetchShinagawaJmaWarnings(): Promise<ShinagawaJmaAlertState | null> {
  try {
    const res = await fetch(JMA_TOKYO_WARNING_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      reportDatetime?: string;
      areaTypes?: Array<{
        areas?: Array<{
          code?: string;
          warnings?: Array<{ code?: string; status?: string }>;
        }>;
      }>;
    };

    const area = data.areaTypes?.[1]?.areas?.find((a) => a.code === '1310900');
    const rawWarnings = area?.warnings ?? [];

    const items: JmaActiveWarning[] = [];
    let highest: JmaAlertSeverity = 'none';

    for (const w of rawWarnings) {
      const status = String(w.status ?? '');
      if (
        !w.code ||
        status === '解除' ||
        status === '発表警報・注意報はなし'
      ) {
        continue;
      }
      const meta = JMA_WARNING_CODE_MAP[w.code] ?? {
        label: `気象情報(${w.code})`,
        severity: 'advisory' as JmaAlertSeverity,
      };
      items.push({
        code: w.code,
        label: meta.label,
        severity: meta.severity,
        status,
      });
      if (SEVERITY_ORDER[meta.severity] > SEVERITY_ORDER[highest]) {
        highest = meta.severity;
      }
    }

    return {
      reportDatetime: data.reportDatetime ?? '',
      highestSeverity: highest,
      items,
      officialUrl: JMA_SHINAGAWA_PAGE_URL,
    };
  } catch {
    return null;
  }
}
