import {
  BarChart3,
  Loader2,
  MapPin,
  Printer,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  loadDistrictDashboardData,
  type DistrictDashboardData,
  type TownComparisonRow,
} from '../core/districtComparisonService';

interface DistrictDashboardModalProps {
  open: boolean;
  onClose: () => void;
  onFocusTown: (row: TownComparisonRow) => void;
  onDiagnoseTown: (row: TownComparisonRow) => void;
}

type SortKey =
  | 'totalRank'
  | 'fireRank'
  | 'density'
  | 'radioDist'
  | 'shelterDist'
  | 'hiyari';

export function DistrictDashboardModal({
  open,
  onClose,
  onFocusTown,
  onDiagnoseTown,
}: DistrictDashboardModalProps) {
  const [data, setData] = useState<DistrictDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('totalRank');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open || data) return;
    let active = true;
    setLoading(true);
    void loadDistrictDashboardData().then((res) => {
      if (!active) return;
      setData(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [open, data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const filtered = data.towns.filter((t) => {
      if (selectedDistrict !== 'all' && t.district !== selectedDistrict) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) || t.district.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'totalRank') {
        return (b.totalRank ?? -1) - (a.totalRank ?? -1) || b.densityPerHa - a.densityPerHa;
      }
      if (sortBy === 'fireRank') {
        return (b.fireRank ?? -1) - (a.fireRank ?? -1) || (b.totalRank ?? -1) - (a.totalRank ?? -1);
      }
      if (sortBy === 'density') {
        return b.densityPerHa - a.densityPerHa;
      }
      if (sortBy === 'radioDist') {
        return (b.nearestRadioMeters ?? -1) - (a.nearestRadioMeters ?? -1);
      }
      if (sortBy === 'shelterDist') {
        return (b.nearestShelterMeters ?? -1) - (a.nearestShelterMeters ?? -1);
      }
      return b.hiyari300m - a.hiyari300m;
    });
  }, [data, selectedDistrict, sortBy, query]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="品川区 5大地区・130町丁目 防災カルテ比較ダッシュボード"
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div className="modal-title-row">
            <BarChart3 size={18} />
            <h2>品川区 5大地区・130町丁目 防災カルテ比較ダッシュボード</h2>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="diagnosis-print-btn"
              onClick={() => window.print()}
            >
              <Printer size={13} />
              <span>A4印刷</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="閉じる"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {loading || !data ? (
            <div className="diagnosis-loading">
              <Loader2 size={18} className="spin-icon" />
              <span>
                国勢調査・東京都第9回地域危険度・街頭消火器・防災無線・避難所・ヒヤリハットを町丁目別に集計中...
              </span>
            </div>
          ) : (
            <div className="prep-section">
              <p className="modal-intro">
                品川区・東京都の公式実データをもとに、5大地区および全{data.towns.length}町丁目の防災指標を横断比較できます。地域説明会やご自宅周辺の弱点把握にご活用ください。
              </p>

              {/* 5大地区サマリーカード */}
              <div className="district-summary-grid">
                {data.districts.map((d) => {
                  const active = selectedDistrict === d.district;
                  return (
                    <button
                      key={d.district}
                      type="button"
                      className={`district-summary-card ${active ? 'is-active' : ''}`}
                      onClick={() =>
                        setSelectedDistrict(active ? 'all' : d.district)
                      }
                    >
                      <div className="dist-card-top">
                        <strong>{d.district}</strong>
                        <span>{d.townCount}町丁目</span>
                      </div>
                      <div className="dist-card-pop">
                        人口 {d.totalPopulation.toLocaleString()}人
                      </div>
                      <div className="dist-card-stats">
                        <span>
                          平均危険度: <strong>{d.avgTotalRank ?? '—'}</strong>
                        </span>
                        <span>
                          ランク4以上: <strong>{d.highRiskTownCount}</strong>
                        </span>
                      </div>
                      <div className="dist-card-stats">
                        <span>無線平均: {d.avgRadioMeters ?? '—'}m</span>
                        <span>避難所平均: {d.avgShelterMeters ?? '—'}m</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 検索・ソートバー */}
              <div className="dashboard-filter-bar">
                <div className="dashboard-search-box">
                  <Search size={14} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="町丁目名で検索（例: 豊町, 荏原, 東品川）"
                  />
                </div>
                <label className="dashboard-sort-wrap">
                  <span>並び替え：</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                  >
                    <option value="totalRank">総合危険度が高い順</option>
                    <option value="fireRank">火災危険度が高い順</option>
                    <option value="density">人口密度が高い順</option>
                    <option value="radioDist">防災無線が遠い順（死角候補）</option>
                    <option value="shelterDist">避難所が遠い順</option>
                    <option value="hiyari">ヒヤリハットが多い順</option>
                  </select>
                </label>
              </div>

              {/* 町丁目比較テーブル */}
              <div className="prep-table-wrap dashboard-table-wrap">
                <table className="prep-table dashboard-table">
                  <thead>
                    <tr>
                      <th>町丁目（地区）</th>
                      <th>人口 / 密度</th>
                      <th>総合 / 倒壊 / 火災</th>
                      <th>消火器(300m)</th>
                      <th>防災無線</th>
                      <th>避難所</th>
                      <th>ヒヤリ</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.name}>
                        <td>
                          <strong>{r.name}</strong>
                          <br />
                          <small>{r.district}・{r.groundType}</small>
                        </td>
                        <td>
                          {r.population.toLocaleString()}人
                          <br />
                          <small>{r.densityPerHa.toLocaleString()}人/ha</small>
                        </td>
                        <td>
                          {r.totalRank !== null ? (
                            <span
                              className={`metric-badge is-${
                                r.totalRank >= 4
                                  ? 'high'
                                  : r.totalRank === 3
                                  ? 'mid'
                                  : 'low'
                              }`}
                            >
                              {r.totalRank}（倒{r.collapseRank}・火{r.fireRank}）
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>{r.extinguishers300m}本</td>
                        <td>
                          <span
                            className={
                              (r.nearestRadioMeters ?? 0) >= 280
                                ? 'dist-warn-text'
                                : ''
                            }
                          >
                            {r.nearestRadioMeters !== null
                              ? `${r.nearestRadioMeters}m`
                              : '—'}
                          </span>
                        </td>
                        <td>
                          {r.nearestShelterMeters !== null
                            ? `${r.nearestShelterMeters}m`
                            : '—'}
                        </td>
                        <td>{r.hiyari300m}件</td>
                        <td>
                          <div className="dashboard-row-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              title={`${r.name}へ地図移動`}
                              onClick={() => {
                                onFocusTown(r);
                                onClose();
                              }}
                            >
                              <MapPin size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn is-diagnose-btn"
                              title={`${r.name}の総合防災カルテを診断`}
                              onClick={() => {
                                onDiagnoseTown(r);
                                onClose();
                              }}
                            >
                              <ShieldCheck size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
