import {
  CheckSquare,
  Flame,
  Loader2,
  MapPinPlus,
  Printer,
  Radio,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildChokaiDrillSummary,
  type ChokaiDrillSummary,
} from '../core/chokaiDrillService';
import type { ChokaiRecord } from './Sidebar/ChokaiDirectoryPanel';

interface ChokaiDrillModalProps {
  chokai: ChokaiRecord | null;
  onClose: () => void;
  onStartWalkthroughPin?: (chokai: ChokaiRecord) => void;
}

const DEFAULT_CHECK_ITEMS = [
  '町会内の一時集合場所と区民避難所までの安全なルート（狭い路地・ブロック塀の危険箇所）を確認した',
  '街頭消火器・消火栓・防火水槽の位置と、初期消火器の点検・使い方を共有した',
  '豪雨や強風時に防災行政無線スピーカーが聞こえにくい場所を確認し、区公式メール・LINE等の併用を周知した',
  '高齢者・要配慮者の安否確認担当と、最寄り二次避難所・バリアフリートイレの位置を確認した',
  '水防用土のう置場と災害時給水ステーションへの運搬ルート（台車・リュック等）を確認した',
];

export function ChokaiDrillModal({
  chokai,
  onClose,
  onStartWalkthroughPin,
}: ChokaiDrillModalProps) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<ChokaiDrillSummary | null>(null);
  const [checked, setChecked] = useState<boolean[]>(() =>
    DEFAULT_CHECK_ITEMS.map(() => false)
  );
  const [walkNote, setWalkNote] = useState('');

  useEffect(() => {
    if (!chokai) {
      setSummary(null);
      return;
    }
    let active = true;
    setLoading(true);
    setChecked(DEFAULT_CHECK_ITEMS.map(() => false));
    void buildChokaiDrillSummary(chokai).then((res) => {
      if (!active) return;
      setSummary(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [chokai]);

  if (!chokai) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${chokai.name} 防災訓練・まち歩き点検シート`}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div className="modal-title-row">
            <Users size={18} />
            <h2>{chokai.name} 専用 防災訓練＆まち歩き点検シート</h2>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="diagnosis-print-btn"
              onClick={() => window.print()}
            >
              <Printer size={13} />
              <span>A4印刷・PDF保存</span>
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
          {loading || !summary ? (
            <div className="diagnosis-loading">
              <Loader2 size={18} className="spin-icon" />
              <span>町会周辺の初期消火水利・防災無線・防災拠点を公式データから集計中...</span>
            </div>
          ) : (
            <div className="prep-section">
              <div className="drill-meta-banner">
                <div>
                  <strong>
                    {chokai.name}（{chokai.region}）
                  </strong>
                  <p>{chokai.addressArea || '品川区公式町会区域'}</p>
                </div>
                {onStartWalkthroughPin && (
                  <button
                    type="button"
                    className="prep-ext-btn"
                    onClick={() => {
                      onStartWalkthroughPin(chokai);
                      onClose();
                    }}
                  >
                    <MapPinPlus size={13} /> まち歩き気づきをピン登録
                  </button>
                )}
              </div>

              <div className="prep-result-grid">
                <div className="prep-result-box">
                  <span>
                    <Flame size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    半径{summary.radiusMeters}m 街頭消火器
                  </span>
                  <strong>{summary.extinguisherCount} 本</strong>
                  <small>品川区公式オープンデータ実数</small>
                </div>
                <div className="prep-result-box">
                  <span>消火栓 / 防火水槽</span>
                  <strong>
                    {summary.hydrantCount} / {summary.cisternCount}
                  </strong>
                  <small>半径{summary.radiusMeters}m圏内の消防水利</small>
                </div>
                <div className="prep-result-box is-emphasis">
                  <span>
                    <Radio size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    最寄り防災行政無線
                  </span>
                  <strong>
                    {summary.nearestRadio
                      ? `約 ${summary.nearestRadio.distanceMeters} m`
                      : 'データ外'}
                  </strong>
                  <small>
                    {summary.nearestRadio?.mayBeHardToHear
                      ? '⚠ 豪雨時は聞こえにくい可能性あり'
                      : '目安到達範囲内（屋外）'}
                  </small>
                </div>
                <div className="prep-result-box">
                  <span>最寄り区民避難所</span>
                  <strong style={{ fontSize: '0.92rem' }}>
                    {chokai.nearestShelter}
                  </strong>
                  <small>地域危険度: {chokai.regionalRisk}</small>
                </div>
              </div>

              <div className="prep-table-wrap">
                <table className="prep-table">
                  <thead>
                    <tr>
                      <th>防災項目（公式データ自動集計）</th>
                      <th>最寄り拠点・リスク状況</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>地震・液状化・想定震度</td>
                      <td>
                        地域危険度：{chokai.regionalRisk} ／ 液状化：{chokai.liquefaction} ／ 想定震度：{chokai.seismic}
                      </td>
                    </tr>
                    <tr>
                      <td>最寄り 水防用土のう置場</td>
                      <td>
                        {summary.nearestSandbag
                          ? `${summary.nearestSandbag.name}（約${summary.nearestSandbag.distanceMeters}m ${summary.nearestSandbag.detail}）`
                          : 'データ外'}
                      </td>
                    </tr>
                    <tr>
                      <td>最寄り 災害時給水ステーション</td>
                      <td>
                        {summary.nearestWater
                          ? `${summary.nearestWater.name}（約${summary.nearestWater.distanceMeters}m ${summary.nearestWater.detail}）`
                          : 'データ外'}
                      </td>
                    </tr>
                    <tr>
                      <td>最寄り 医療救護所</td>
                      <td>
                        {summary.nearestMedical
                          ? `${summary.nearestMedical.name}（約${summary.nearestMedical.distanceMeters}m ${summary.nearestMedical.detail}）`
                          : 'データ外'}
                      </td>
                    </tr>
                    <tr>
                      <td>最寄り バリアフリートイレ</td>
                      <td>
                        {summary.nearestToilet
                          ? `${summary.nearestToilet.name}（約${summary.nearestToilet.distanceMeters}m・${summary.nearestToilet.detail}）`
                          : 'データ外'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="drill-checklist-box">
                <h4>
                  <CheckSquare size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  町会・自主防災組織 まち歩き点検チェックリスト
                </h4>
                <div className="drill-checklist-items">
                  {DEFAULT_CHECK_ITEMS.map((item, idx) => (
                    <label key={idx} className="drill-check-row">
                      <input
                        type="checkbox"
                        checked={checked[idx]}
                        onChange={(e) => {
                          const next = [...checked];
                          next[idx] = e.target.checked;
                          setChecked(next);
                        }}
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
                <label className="prep-field" style={{ marginTop: 10 }}>
                  <span>まち歩きで気づいた危険箇所・地域メモ（印刷反映）</span>
                  <input
                    type="text"
                    className="prep-text-input"
                    value={walkNote}
                    onChange={(e) => setWalkNote(e.target.value)}
                    placeholder="例：〇〇通り角のブロック塀に注意、豪雨時は△△付近で防災無線が反響して聞き取りにくい"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
