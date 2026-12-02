import { Loader2, MapPin, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DATA_SOURCES } from '../../config/dataSources';

export interface ChokaiRecord {
  name: string;
  region: string;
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

interface ChokaiDirectoryPanelProps {
  selectedChokaiName: string | null;
  onSelectChokai: (record: ChokaiRecord) => void;
  onDiagnoseChokai: (record: ChokaiRecord) => void;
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

function getRegionOrderIndex(region: string): number {
  const idx = OFFICIAL_REGION_ORDER.indexOf(region);
  return idx >= 0 ? idx : OFFICIAL_REGION_ORDER.length + 1;
}

function getOfficialPortalId(url?: string): number {
  if (!url) return Number.MAX_SAFE_INTEGER;
  const m = url.match(/\/(\d+)\/?$/);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

let cachedRecords: ChokaiRecord[] | null = null;

export function ChokaiDirectoryPanel({
  selectedChokaiName,
  onSelectChokai,
  onDiagnoseChokai,
}: ChokaiDirectoryPanelProps) {
  const [records, setRecords] = useState<ChokaiRecord[]>(
    () => cachedRecords ?? []
  );
  const [loading, setLoading] = useState<boolean>(!cachedRecords);
  const [query, setQuery] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');

  useEffect(() => {
    if (cachedRecords) return;
    let cancelled = false;
    setLoading(true);
    void fetch(DATA_SOURCES.localBoundaries.chokaiGeoJson)
      .then((res) => res.json())
      .then(
        (geo: {
          features?: Array<{
            properties?: Record<string, unknown>;
          }>;
        }) => {
          if (cancelled) return;
          const list: ChokaiRecord[] = [];
          for (const f of geo.features ?? []) {
            const p = f.properties ?? {};
            const name = String(p['名称'] ?? '').trim();
            const lon = Number(p['_lon']);
            const lat = Number(p['_lat']);
            if (!name || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;
            list.push({
              name,
              region: String(p['地域区分'] ?? '品川区'),
              addressArea: String(p['対象区域'] ?? ''),
              regionalRisk: String(p['地域危険度'] ?? 'データ外'),
              liquefaction: String(p['液状化リスク'] ?? 'データ外'),
              seismic: String(p['想定震度_都心南部'] ?? 'データ外'),
              nearestShelter: String(p['最寄り避難所'] ?? '情報なし'),
              intro: p['町会の紹介'] ? String(p['町会の紹介']) : undefined,
              officialUrl: p['公式ページ'] ? String(p['公式ページ']) : undefined,
              longitude: lon,
              latitude: lat,
            });
          }
          // 品川区公式の13地域順 → 公式ポータル掲載順（ID昇順）→ 町会名順で整列
          list.sort((a, b) => {
            const regDiff =
              getRegionOrderIndex(a.region) - getRegionOrderIndex(b.region);
            if (regDiff !== 0) return regDiff;
            const aUnreg = a.name.includes('未登録') ? 1 : 0;
            const bUnreg = b.name.includes('未登録') ? 1 : 0;
            if (aUnreg !== bUnreg) return aUnreg - bUnreg;
            const idDiff =
              getOfficialPortalId(a.officialUrl) -
              getOfficialPortalId(b.officialUrl);
            if (idDiff !== 0) return idDiff;
            return a.name.localeCompare(b.name, 'ja');
          });
          cachedRecords = list;
          setRecords(list);
          setLoading(false);
        }
      )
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

  const filtered = useMemo(() => {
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

  return (
    <div className="chokai-directory-panel">
      <div className="sidebar-search">
        <Search size={14} className="search-icon" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="町会名・町丁目で検索（例: 大井2丁目, 戸越）"
          aria-label="町会・自治会を検索"
        />
      </div>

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
            <Loader2 size={16} className="spin-icon" /> 町会データを読み込み中...
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            一致する町会・自治会が見つかりません。
          </div>
        ) : (
          filtered.map((rec, idx) => {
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
                    if (e.key === 'Enter' || e.key === ' ') onSelectChokai(rec);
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
    </div>
  );
}
