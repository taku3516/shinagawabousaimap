import {
  Compass,
  ExternalLink,
  Footprints,
  Landmark,
  Loader2,
  MapPin,
  Printer,
  Route,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  formatSeismicClass,
  type HazardDiagnosisReport,
  type NearestShelter,
} from '../../core/hazardDiagnosisService';
import { RubyText, useI18n } from '../../core/i18n';
import type { UserPin } from '../../core/userPins';

interface HazardDiagnosisCardProps {
  loading: boolean;
  report: HazardDiagnosisReport | null;
  pins: UserPin[];
  guideVisible: boolean;
  onToggleGuide: () => void;
  onFocusShelter: (shelter: NearestShelter) => void;
  onGroundViewShelter: (shelter: NearestShelter) => void;
  onOpenSubsidyMatcher?: (report: HazardDiagnosisReport) => void;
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
  pins,
  guideVisible,
  onToggleGuide,
  onFocusShelter,
  onGroundViewShelter,
  onOpenSubsidyMatcher,
  onClose,
}: HazardDiagnosisCardProps) {
  const { t } = useI18n();
  if (!loading && !report) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <section className="diagnosis-card" aria-label="総合防災カルテ">
        <div className="diagnosis-header">
          <div className="diagnosis-title-group">
            <ShieldCheck size={18} className="diagnosis-icon" />
            <div>
              <h3>
                <RubyText text={t('diagTitle')} />
              </h3>
              <span className="diagnosis-subtitle">
                <RubyText
                  text={report ? report.targetLabel : '公式データを横断照会中...'}
                />
              </span>
            </div>
          </div>
          <div className="diagnosis-header-actions">
            {report && (
              <button
                type="button"
                className="diagnosis-print-btn"
                onClick={handlePrint}
                title="A4 1枚の防災カードとして印刷・PDF保存"
              >
                <Printer size={13} />
                <span>
                  <RubyText text={t('diagPrint')} />
                </span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="防災カルテを閉じる"
            >
              <X size={16} />
            </button>
          </div>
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
                <span className="metric-label">
                  <RubyText text={t('diagElevation')} />
                </span>
                <strong className="metric-value">
                  {report.elevationMeters !== null
                    ? `${report.elevationMeters.toFixed(1)} m`
                    : '取得不可'}
                </strong>
                {report.elevationHint && (
                  <span className="metric-sub">
                    <RubyText text={report.elevationHint} />
                  </span>
                )}
              </div>

              <div className="diagnosis-metric-box">
                <span className="metric-label">
                  <RubyText text={t('diagLiquefaction')} />
                </span>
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
                <span className="metric-label">
                  <RubyText text={t('diagSeismic')} />
                </span>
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
                <span className="metric-label">
                  <RubyText text={t('diagRegionalRisk')} />
                </span>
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
                <span>
                  <RubyText text={t('diagNearestShelters')} />
                </span>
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

            {/* 周辺の防災拠点（給水・土のう・医療救護所・二次避難所） */}
            {report.nearestResources.length > 0 && (
              <div className="diagnosis-shelters-section">
                <div className="diagnosis-shelters-header">
                  <span>
                    <RubyText text={t('diagNearestResources')} />
                  </span>
                </div>
                <div className="diagnosis-resource-grid">
                  {report.nearestResources.map((r) => (
                    <button
                      key={`${r.category}-${r.name}`}
                      type="button"
                      className="diagnosis-resource-chip"
                      onClick={() =>
                        onFocusShelter({
                          name: r.name,
                          kind: r.categoryLabel,
                          isWide: false,
                          address: r.detail,
                          capacity: '',
                          longitude: r.longitude,
                          latitude: r.latitude,
                          distanceMeters: r.distanceMeters,
                          directionLabel: r.directionLabel,
                        })
                      }
                      title={`${r.name} へカメラ移動`}
                    >
                      <span className="resource-cat-label">{r.categoryLabel}</span>
                      <strong className="resource-name">{r.name}</strong>
                      <span className="resource-dist">
                        {r.directionLabel} 約
                        {r.distanceMeters >= 1000
                          ? `${(r.distanceMeters / 1000).toFixed(2)}km`
                          : `${r.distanceMeters}m`}
                        {r.detail ? ` ・ ${r.detail}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 品川区×東京都 公式支援制度・助成金ナビ */}
            {report.recommendedSupports.length > 0 && (
              <div className="diagnosis-shelters-section">
                <div className="diagnosis-shelters-header">
                  <span>
                    <Landmark
                      size={13}
                      style={{ verticalAlign: '-2px', marginRight: 4 }}
                    />
                    <RubyText text={t('diagSupports')} />
                  </span>
                  {onOpenSubsidyMatcher && (
                    <button
                      type="button"
                      className="guide-toggle-btn is-active"
                      onClick={() => onOpenSubsidyMatcher(report)}
                    >
                      <span>
                        <RubyText text={t('diagDetailedMatch')} />
                      </span>
                    </button>
                  )}
                </div>
                <div className="diagnosis-support-list">
                  {report.recommendedSupports.map((sp) => (
                    <div key={sp.title} className="diagnosis-support-card">
                      <div className="support-card-top">
                        <span
                          className={`support-badge ${
                            sp.jurisdiction.includes('東京都') ? 'is-metro' : 'is-ward'
                          }`}
                        >
                          {sp.jurisdiction}
                        </span>
                        <a
                          href={sp.url}
                          target="_blank"
                          rel="noreferrer"
                          className="support-link"
                        >
                          公式案内 <ExternalLink size={11} />
                        </a>
                      </div>
                      <strong className="support-title">{sp.title}</strong>
                      <p className="support-reason">{sp.reason}</p>
                      <p className="support-summary">{sp.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      )}
      </section>

      {/* A4 印刷 / PDF保存専用シート（通常画面では非表示、@media print でのみ出力） */}
      {report && (
        <div className="print-sheet-only" aria-hidden="true">
          <div className="print-sheet-header">
            <div>
              <h1>品川区 わが家の防災カルテ（A4保存版）</h1>
              <p>
                診断地点: <strong>{report.targetLabel}</strong>（
                {report.townName ? `品川区 ${report.townName}` : '品川区周辺'} / 緯度{' '}
                {report.latitude.toFixed(5)}・経度 {report.longitude.toFixed(5)}）
              </p>
            </div>
            <div className="print-sheet-date">
              作成日: {new Date().toLocaleDateString('ja-JP')}
            </div>
          </div>

          <h2>1. 公式データによる災害リスク診断</h2>
          <table className="print-table">
            <tbody>
              <tr>
                <th>海抜標高（国土地理院 1m DEM）</th>
                <td>
                  {report.elevationMeters !== null
                    ? `${report.elevationMeters.toFixed(1)} m`
                    : '取得不可'}
                  {report.elevationHint ? `（${report.elevationHint}）` : ''}
                </td>
              </tr>
              <tr>
                <th>液状化リスク（東京都 令和7年度版）</th>
                <td>
                  {report.liquefaction
                    ? `${report.liquefaction.label}${
                        report.liquefaction.pl !== null
                          ? `（参考PL値: ${report.liquefaction.pl.toFixed(1)}）`
                          : ''
                      }`
                    : '対象メッシュ外'}
                </td>
              </tr>
              <tr>
                <th>想定震度（東京都 首都直下地震等）</th>
                <td>
                  都心南部直下: {formatSeismicClass(report.seismic?.toshinNanbuMax ?? null)} / 大正関東:{' '}
                  {formatSeismicClass(report.seismic?.taishoKantoMax ?? null)} / 南海トラフ:{' '}
                  {formatSeismicClass(report.seismic?.nankaiTroughMax ?? null)}
                </td>
              </tr>
              <tr>
                <th>地域危険度（東京都 第9回測定調査）</th>
                <td>
                  {report.regionalRisk
                    ? `総合ランク ${report.regionalRisk.totalRank}/5（建物倒壊 ${report.regionalRisk.collapseRank}・火災 ${report.regionalRisk.fireRank}・地盤分類: ${report.regionalRisk.groundType}）`
                    : '品川区町丁目データ外'}
                </td>
              </tr>
            </tbody>
          </table>

          <h2>2. 最寄りの公式避難所 TOP 3</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>順位</th>
                <th>施設名</th>
                <th>方角・距離（徒歩目安）</th>
                <th>住所</th>
              </tr>
            </thead>
            <tbody>
              {report.nearestShelters.map((s, idx) => (
                <tr key={`${s.name}-${idx}`}>
                  <td>#{idx + 1}</td>
                  <td>{s.name}</td>
                  <td>
                    {s.directionLabel} 約
                    {s.distanceMeters >= 1000
                      ? `${(s.distanceMeters / 1000).toFixed(2)}km`
                      : `${s.distanceMeters}m`}
                    （徒歩約{Math.max(1, Math.ceil(s.distanceMeters / 70))}分）
                  </td>
                  <td>{s.address}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {pins.length > 0 && (
            <>
              <h2>3. 登録済みマイピン（家族の集合場所・重要拠点メモ）</h2>
              <table className="print-table">
                <thead>
                  <tr>
                    <th>名称</th>
                    <th>タグ</th>
                    <th>メモ</th>
                  </tr>
                </thead>
                <tbody>
                  {pins.slice(0, 10).map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.tags.join(', ') || 'なし'}</td>
                      <td>{p.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <p className="print-sheet-footer">
            出典: 国土交通省 Project PLATEAU（品川区2025年度版）・国土地理院・東京都総務局／都市整備局／建設局 公式オープンデータ。
            実際の避難時は品川区公式の避難情報・気象情報をご確認ください。
          </p>
        </div>
      )}
    </>
  );
}
