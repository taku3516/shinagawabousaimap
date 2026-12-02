import {
  Compass,
  Footprints,
  Loader2,
  MapPin,
  Route,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  formatSeismicClass,
  type HazardDiagnosisReport,
  type NearestShelter,
} from '../../core/hazardDiagnosisService';

interface HazardDiagnosisCardProps {
  loading: boolean;
  report: HazardDiagnosisReport | null;
  guideVisible: boolean;
  onToggleGuide: () => void;
  onFocusShelter: (shelter: NearestShelter) => void;
  onGroundViewShelter: (shelter: NearestShelter) => void;
  onClose: () => void;
}

function getRankTone(rank: number): 'high' | 'mid' | 'low' {
  if (rank >= 4) return 'high';
  if (rank === 3) return 'mid';
  return 'low';
}

export function HazardDiagnosisCard({
  loading,
  report,
  guideVisible,
  onToggleGuide,
  onFocusShelter,
  onGroundViewShelter,
  onClose,
}: HazardDiagnosisCardProps) {
  if (!loading && !report) return null;

  return (
    <section
      className="diagnosis-card"
      aria-label="総合防災カルテ"
    >
      <div className="diagnosis-header">
        <div className="diagnosis-title-group">
          <ShieldCheck size={18} className="diagnosis-icon" />
          <div>
            <h3>総合防災カルテ</h3>
            <span className="diagnosis-subtitle">
              {report ? report.targetLabel : '公式データを横断照会中...'}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="防災カルテを閉じる"
        >
          <X size={16} />
        </button>
      </div>

      {loading && !report ? (
        <div className="diagnosis-loading">
          <Loader2 size={18} className="spin-icon" />
          <span>標高・震度・液状化・地域危険度・最寄り避難所を解析中...</span>
        </div>
      ) : (
        report && (
          <div className="diagnosis-body">
            <div className="diagnosis-meta-row">
              <span>
                {report.townName ? `品川区 ${report.townName}` : '品川区周辺'}
              </span>
              <span>
                {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
              </span>
            </div>

            {/* 4つの主要リスク指標グリッド */}
            <div className="diagnosis-metrics-grid">
              <div className="diagnosis-metric-box">
                <span className="metric-label">海抜標高（1m DEM）</span>
                <strong className="metric-value">
                  {report.elevationMeters !== null
                    ? `${report.elevationMeters.toFixed(1)} m`
                    : '取得不可'}
                </strong>
                {report.elevationHint && (
                  <span className="metric-sub">{report.elevationHint}</span>
                )}
              </div>

              <div className="diagnosis-metric-box">
                <span className="metric-label">液状化リスク（R7公式）</span>
                {report.liquefaction ? (
                  <>
                    <strong
                      className={`metric-badge is-${
                        report.liquefaction.rank === 'high'
                          ? 'high'
                          : report.liquefaction.rank === 'medium'
                          ? 'mid'
                          : 'low'
                      }`}
                    >
                      {report.liquefaction.rank === 'high'
                        ? '可能性が高い'
                        : report.liquefaction.rank === 'medium'
                        ? '可能性がある'
                        : '可能性が低い'}
                    </strong>
                    {report.liquefaction.pl !== null && (
                      <span className="metric-sub">
                        参考PL値: {report.liquefaction.pl.toFixed(1)}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="metric-sub">品川区対象メッシュ外</span>
                )}
              </div>

              <div className="diagnosis-metric-box">
                <span className="metric-label">都心南部直下（最大）</span>
                <strong className="metric-value-sm">
                  {formatSeismicClass(report.seismic?.toshinNanbuMax ?? null)}
                </strong>
                {report.seismic && (
                  <span className="metric-sub">
                    大正関東: {formatSeismicClass(report.seismic.taishoKantoMax)}
                  </span>
                )}
              </div>

              <div className="diagnosis-metric-box">
                <span className="metric-label">地域危険度（第9回）</span>
                {report.regionalRisk ? (
                  <>
                    <strong
                      className={`metric-badge is-${getRankTone(
                        report.regionalRisk.totalRank
                      )}`}
                    >
                      総合ランク {report.regionalRisk.totalRank} / 5
                    </strong>
                    <span className="metric-sub">
                      倒壊 {report.regionalRisk.collapseRank} ・ 火災{' '}
                      {report.regionalRisk.fireRank}（{report.regionalRisk.groundType}）
                    </span>
                  </>
                ) : (
                  <span className="metric-sub">品川区町丁目データ外</span>
                )}
              </div>
            </div>

            {/* 最寄り避難所 TOP 3 + 3Dガイドライン切替 */}
            <div className="diagnosis-shelters-section">
              <div className="diagnosis-shelters-header">
                <span>最寄りの公式避難所 TOP 3</span>
                <button
                  type="button"
                  className={`guide-toggle-btn ${guideVisible ? 'is-active' : ''}`}
                  onClick={onToggleGuide}
                >
                  <Route size={13} />
                  <span>{guideVisible ? '3Dガイド表示中' : '3Dガイド表示'}</span>
                </button>
              </div>

              <div className="diagnosis-shelter-list">
                {report.nearestShelters.map((s, idx) => (
                  <div key={`${s.name}-${idx}`} className="diagnosis-shelter-item">
                    <div className="diagnosis-shelter-main">
                      <span className="shelter-rank-num">#{idx + 1}</span>
                      <div className="diagnosis-shelter-info">
                        <div className="diagnosis-shelter-name">{s.name}</div>
                        <div className="diagnosis-shelter-sub">
                          <Compass size={11} />
                          <span>
                            {s.directionLabel} 約{' '}
                            {s.distanceMeters >= 1000
                              ? `${(s.distanceMeters / 1000).toFixed(2)}km`
                              : `${s.distanceMeters}m`}
                          </span>
                          <span>・徒歩約{Math.max(1, Math.ceil(s.distanceMeters / 70))}分</span>
                        </div>
                      </div>
                    </div>
                    <div className="diagnosis-shelter-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        title="この避難所へカメラ移動"
                        onClick={() => onFocusShelter(s)}
                      >
                        <MapPin size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="地上視点で見る"
                        onClick={() => onGroundViewShelter(s)}
                      >
                        <Footprints size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      )}
    </section>
  );
}
