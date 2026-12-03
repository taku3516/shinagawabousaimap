import { ClipboardList, Loader2, MapPin, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DATA_SOURCES } from '../../config/dataSources';

export interface ChokaiRecord {
  name: string;
  region: string;
  officialOrder: number;
  addressArea: string;
  regionalRisk: string;
  liquefaction: string;
  seismic: string;
  nearestShelter: string;
  intro?: string;
  officialUrl?: string;
  longitude: number;
  latitude: number;
}

export interface ChochomokuRecord {
  name: string;
  district: string;
  population: number;
  households: number;
  areaHa: number;
  regionalRisk: string;
  longitude: number;
  latitude: number;
}

interface ChokaiDirectoryPanelProps {
  selectedChokaiName: string | null;
  selectedTownName: string | null;
  onSelectChokai: (record: ChokaiRecord) => void;
  onDiagnoseChokai: (record: ChokaiRecord) => void;
  onOpenDrillSheet?: (record: ChokaiRecord) => void;
  onSelectTown: (record: ChochomokuRecord) => void;
  onDiagnoseTown: (record: ChochomokuRecord) => void;
}

/**
 * 品川区公式の5地区・13地域センター並び順
 */
const OFFICIAL_REGION_ORDER: readonly string[] = [
  '品川第一地域',
  '品川第二地域',
  '大崎第一地域',
  '大崎第二地域',
  '大井第一地域',
  '大井第二地域',
  '大井第三地域',
  '荏原第一地域',
  '荏原第二地域',
  '荏原第三地域',
  '荏原第四地域',
  '荏原第五地域',
  '八潮地域',
];

const FIVE_DISTRICT_ORDER: readonly string[] = [
  '品川地区',
  '大崎地区',
  '大井地区',
  '荏原地区',
  '八潮地区',
];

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

const TOWN_BASE_ORDER: readonly string[] = Object.keys(DISTRICT_BY_BASE);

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

function toNaturalSortKey(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[一二三四五六七八九]/g, (k) => KANJI_NUM[k] ?? k)
    .replace(/\d+/g, (num) => num.padStart(4, '0'));
}

function extractTownAndChome(
  primaryText: string,
  fallbackText = ''
): { townIdx: number; chome: number } {
  const normalizedPrimary = primaryText
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[一二三四五六七八九]/g, (k) => KANJI_NUM[k] ?? k);
  const normalizedFallback = fallbackText
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[一二三四五六七八九]/g, (k) => KANJI_NUM[k] ?? k);

  // 長い町名（例: 東五反田 > 五反田, 小山台 > 小山）を優先して判定
  const basesByLen = [...TOWN_BASE_ORDER].sort((a, b) => b.length - a.length);

  for (const text of [normalizedPrimary, normalizedFallback]) {
    if (!text) continue;
    for (const base of basesByLen) {
      const pos = text.indexOf(base);
      if (pos >= 0) {
        const after = text.slice(pos + base.length);
        const m = after.match(/^(\d+)/);
        const chome = m ? Number(m[1]) : 99;
        return { townIdx: TOWN_BASE_ORDER.indexOf(base), chome };
      }
    }
  }
  return { townIdx: TOWN_BASE_ORDER.length + 1, chome: 99 };
}

function normalizeTownRiskKey(name: string): string {
  return name
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/([一二三四五六七八九])丁目/g, (_, k: string) => `${KANJI_NUM[k] ?? k}丁目`)
    .replace(/\s+/g, '')
    .trim();
}

function getRegionOrderIndex(region: string): number {
  const idx = OFFICIAL_REGION_ORDER.indexOf(region);
  return idx >= 0 ? idx : OFFICIAL_REGION_ORDER.length + 1;
}

let cachedChokai: ChokaiRecord[] | null = null;
let cachedTowns: ChochomokuRecord[] | null = null;

export function ChokaiDirectoryPanel({
  selectedChokaiName,
  selectedTownName,
  onSelectChokai,
  onDiagnoseChokai,
  onOpenDrillSheet,
  onSelectTown,
  onDiagnoseTown,
}: ChokaiDirectoryPanelProps) {
  const [subTab, setSubTab] = useState<'chokai' | 'town'>('chokai');
  const [records, setRecords] = useState<ChokaiRecord[]>(
    () => cachedChokai ?? []
  );
  const [towns, setTowns] = useState<ChochomokuRecord[]>(
    () => cachedTowns ?? []
  );
  const [loading, setLoading] = useState<boolean>(!cachedChokai || !cachedTowns);
  const [query, setQuery] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');

  useEffect(() => {
    if (cachedChokai && cachedTowns) return;
    let cancelled = false;
    setLoading(true);

    void Promise.all([
      cachedChokai
        ? Promise.resolve(cachedChokai)
        : fetch(DATA_SOURCES.localBoundaries.chokaiGeoJson)
            .then((res) => res.json())
            .then(
              (geo: {
                features?: Array<{ properties?: Record<string, unknown> }>;
              }) => {
                const list: ChokaiRecord[] = [];
                for (const f of geo.features ?? []) {
                  const p = f.properties ?? {};
                  const name = String(p['名称'] ?? '').trim();
                  const lon = Number(p['_lon']);
                  const lat = Number(p['_lat']);
                  if (!name || !Number.isFinite(lon) || !Number.isFinite(lat)) {
                    continue;
                  }
                  list.push({
                    name,
                    region: String(p['地域区分'] ?? '品川区'),
                    officialOrder: Number.isFinite(Number(p['_officialOrder']))
                      ? Number(p['_officialOrder'])
                      : 9999,
                    addressArea: String(p['対象区域'] ?? ''),
                    regionalRisk: String(p['地域危険度'] ?? 'データ外'),
                    liquefaction: String(p['液状化リスク'] ?? 'データ外'),
                    seismic: String(p['想定震度_都心南部'] ?? 'データ外'),
                    nearestShelter: String(p['最寄り避難所'] ?? '情報なし'),
                    intro: p['町会の紹介'] ? String(p['町会の紹介']) : undefined,
                    officialUrl: p['公式ページ']
                      ? String(p['公式ページ'])
                      : undefined,
                    longitude: lon,
                    latitude: lat,
                  });
                }
                // 品川区公式ページ（13地域センター管内の町会・自治会）の並び順に完全準拠
                list.sort((a, b) => {
                  if (a.officialOrder !== b.officialOrder) {
                    return a.officialOrder - b.officialOrder;
                  }
                  const regDiff =
                    getRegionOrderIndex(a.region) -
                    getRegionOrderIndex(b.region);
                  if (regDiff !== 0) return regDiff;
                  return toNaturalSortKey(a.name).localeCompare(
                    toNaturalSortKey(b.name),
                    'ja'
                  );
                });
                cachedChokai = list;
                return list;
              }
            ),
      cachedTowns
        ? Promise.resolve(cachedTowns)
        : Promise.all([
            fetch(DATA_SOURCES.localBoundaries.chochomokuTopoJson).then((r) =>
              r.json()
            ),
            fetch(DATA_SOURCES.localBoundaries.regionalRiskJson)
              .then((r) => (r.ok ? r.json() : {}))
              .catch(() => ({})),
          ]).then(([topo, riskMap]) => {
            const geometries =
              (
                Object.values(
                  (topo as { objects: Record<string, { geometries?: unknown[] }> })
                    .objects
                )[0]?.geometries ?? []
              ) as Array<{ properties?: Record<string, unknown> }>;

            const risks = riskMap as Record<
              string,
              {
                groundType: string;
                totalRank: number;
                collapseRank: number;
                fireRank: number;
              }
            >;

            const list: ChochomokuRecord[] = [];
            for (const g of geometries) {
              const p = g.properties ?? {};
              const name = String(p.S_NAME ?? '').trim();
              const lon = Number(p.X_CODE);
              const lat = Number(p.Y_CODE);
              if (!name || !Number.isFinite(lon) || !Number.isFinite(lat)) {
                continue;
              }
              const base = name.replace(/[一二三四五六七八九０-９0-9]+丁目$/, '');
              const district = DISTRICT_BY_BASE[base] ?? '品川区';
              const risk = risks[normalizeTownRiskKey(name)];
              list.push({
                name,
                district,
                population: Number(p.JINKO ?? 0),
                households: Number(p.SETAI ?? 0),
                areaHa: Number(p.AREA ?? 0) / 10000,
                regionalRisk: risk
                  ? `総合ランク ${risk.totalRank}/5（倒壊 ${risk.collapseRank}・火災 ${risk.fireRank} / ${risk.groundType}）`
                  : 'データ外',
                longitude: lon,
                latitude: lat,
              });
            }
            list.sort((a, b) => {
              const dDiff =
                FIVE_DISTRICT_ORDER.indexOf(a.district) -
                FIVE_DISTRICT_ORDER.indexOf(b.district);
              if (dDiff !== 0) return dDiff;
              const aKey = extractTownAndChome(a.name);
              const bKey = extractTownAndChome(b.name);
              if (aKey.townIdx !== bKey.townIdx) {
                return aKey.townIdx - bKey.townIdx;
              }
              if (aKey.chome !== bKey.chome) {
                return aKey.chome - bKey.chome;
              }
              return toNaturalSortKey(a.name).localeCompare(
                toNaturalSortKey(b.name),
                'ja'
              );
            });
            cachedTowns = list;
            return list;
          }),
    ])
      .then(([chokaiList, townList]) => {
        if (cancelled) return;
        setRecords(chokaiList);
        setTowns(townList);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const regions = useMemo(() => {
    const present = new Set(records.map((r) => r.region));
    return OFFICIAL_REGION_ORDER.filter((reg) => present.has(reg));
  }, [records]);

  const filteredChokai = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedRegion !== 'all' && r.region !== selectedRegion) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.addressArea.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q)
      );
    });
  }, [records, selectedRegion, query]);

  const filteredTowns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return towns.filter((t) => {
      if (selectedDistrict !== 'all' && t.district !== selectedDistrict) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.district.toLowerCase().includes(q)
      );
    });
  }, [towns, selectedDistrict, query]);

  return (
    <div className="chokai-directory-panel">
      <div className="directory-subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'chokai'}
          className={`directory-subtab ${subTab === 'chokai' ? 'is-active' : ''}`}
          onClick={() => setSubTab('chokai')}
        >
          町会・自治会 ({records.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'town'}
          className={`directory-subtab ${subTab === 'town' ? 'is-active' : ''}`}
          onClick={() => setSubTab('town')}
        >
          町丁目・人口 ({towns.length})
        </button>
      </div>

      <div className="sidebar-search">
        <Search size={14} className="search-icon" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            subTab === 'chokai'
              ? '町会名・町丁目で検索（例: 大井2丁目, 戸越）'
              : '町丁目・5大地区で検索（例: 広町, 大井一丁目）'
          }
          aria-label="地域を検索"
        />
      </div>

      {subTab === 'chokai' ? (
        <>
          {regions.length > 0 && (
            <div className="category-tabs chokai-region-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={selectedRegion === 'all'}
                className={`cat-tab ${selectedRegion === 'all' ? 'is-active' : ''}`}
                onClick={() => setSelectedRegion('all')}
              >
                すべて ({records.length})
              </button>
              {regions.map((reg) => (
                <button
                  key={reg}
                  type="button"
                  role="tab"
                  aria-selected={selectedRegion === reg}
                  className={`cat-tab ${selectedRegion === reg ? 'is-active' : ''}`}
                  onClick={() => setSelectedRegion(reg)}
                >
                  {reg.replace('地域', '')}
                </button>
              ))}
            </div>
          )}

          <div className="layer-list">
            {loading ? (
              <div className="empty-state">
                <Loader2 size={16} className="spin-icon" /> 読み込み中...
              </div>
            ) : filteredChokai.length === 0 ? (
              <div className="empty-state">
                一致する町会・自治会が見つかりません。
              </div>
            ) : (
              filteredChokai.map((rec, idx) => {
                const isSelected = selectedChokaiName === rec.name;
                return (
                  <div
                    key={`${rec.name}-${idx}`}
                    className={`chokai-list-card ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div
                      className="chokai-list-main"
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectChokai(rec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectChokai(rec);
                        }
                      }}
                    >
                      <div className="chokai-list-header">
                        <span className="chokai-list-name">{rec.name}</span>
                        <span className="chokai-region-badge">{rec.region}</span>
                      </div>
                      <div className="chokai-list-area">{rec.addressArea}</div>
                      <div className="chokai-list-risk">{rec.regionalRisk}</div>
                    </div>
                    <div className="chokai-list-actions">
                      {onOpenDrillSheet && (
                        <button
                          type="button"
                          className="icon-btn"
                          title="この町会専用の防災訓練＆まち歩き点検シート（A4印刷）を作成"
                          aria-label={`${rec.name}の防災訓練シート`}
                          onClick={() => onOpenDrillSheet(rec)}
                        >
                          <ClipboardList size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn is-diagnose-btn"
                        title="この町会エリアの総合防災カルテを診断"
                        aria-label={`${rec.name}の防災カルテ`}
                        onClick={() => onDiagnoseChokai(rec)}
                      >
                        <ShieldCheck size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="この町会へ移動・強調表示"
                        aria-label={`${rec.name}へ移動`}
                        onClick={() => onSelectChokai(rec)}
                      >
                        <MapPin size={15} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <>
          <div className="category-tabs chokai-region-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={selectedDistrict === 'all'}
              className={`cat-tab ${selectedDistrict === 'all' ? 'is-active' : ''}`}
              onClick={() => setSelectedDistrict('all')}
            >
              すべて ({towns.length})
            </button>
            {FIVE_DISTRICT_ORDER.map((dist) => (
              <button
                key={dist}
                type="button"
                role="tab"
                aria-selected={selectedDistrict === dist}
                className={`cat-tab ${selectedDistrict === dist ? 'is-active' : ''}`}
                onClick={() => setSelectedDistrict(dist)}
              >
                {dist.replace('地区', '')}
              </button>
            ))}
          </div>

          <div className="layer-list">
            {loading ? (
              <div className="empty-state">
                <Loader2 size={16} className="spin-icon" /> 読み込み中...
              </div>
            ) : filteredTowns.length === 0 ? (
              <div className="empty-state">
                一致する町丁目が見つかりません。
              </div>
            ) : (
              filteredTowns.map((t) => {
                const isSelected = selectedTownName === t.name;
                return (
                  <div
                    key={t.name}
                    className={`chokai-list-card ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div
                      className="chokai-list-main"
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectTown(t)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') onSelectTown(t);
                      }}
                    >
                      <div className="chokai-list-header">
                        <span className="chokai-list-name">{t.name}</span>
                        <span className="chokai-region-badge">{t.district}</span>
                      </div>
                      <div className="chokai-list-area">
                        人口 {t.population.toLocaleString()}人 ・{' '}
                        {t.households.toLocaleString()}世帯 ・{' '}
                        {t.areaHa.toFixed(1)}ha
                      </div>
                      <div className="chokai-list-risk">{t.regionalRisk}</div>
                    </div>
                    <div className="chokai-list-actions">
                      <button
                        type="button"
                        className="icon-btn is-diagnose-btn"
                        title="この町丁目の総合防災カルテを診断"
                        aria-label={`${t.name}の防災カルテ`}
                        onClick={() => onDiagnoseTown(t)}
                      >
                        <ShieldCheck size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="この町丁目へ移動・強調表示"
                        aria-label={`${t.name}へ移動`}
                        onClick={() => onSelectTown(t)}
                      >
                        <MapPin size={15} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
