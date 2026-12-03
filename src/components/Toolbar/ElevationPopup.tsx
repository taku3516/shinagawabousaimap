import { Loader2, MapPin, Mountain, ShieldCheck, X } from 'lucide-react';
import { RubyText, useI18n } from '../../core/i18n';
import type { ClickedElevationInfo } from '../../core/types';

interface ElevationPopupProps {
  info: ClickedElevationInfo | null;
  onClose: () => void;
  onAddPinHere: (longitude: number, latitude: number) => void;
  onDiagnoseHere: (longitude: number, latitude: number) => void;
}

export function ElevationPopup({
  info,
  onClose,
  onAddPinHere,
  onDiagnoseHere,
}: ElevationPopupProps) {
  const { t } = useI18n();
  if (!info) return null;

  // 画面端からはみ出さないようにポップアップ座標をクランプ
  const popupWidth = 276;
  const popupHeight = 148;
  const margin = 16;
  const maxX =
    typeof window !== 'undefined'
      ? Math.max(margin, window.innerWidth - popupWidth - margin)
      : info.screenX;
  const maxY =
    typeof window !== 'undefined'
      ? Math.max(76, window.innerHeight - popupHeight - 44)
      : info.screenY;

  const left = Math.min(Math.max(info.screenX + 14, margin), maxX);
  const top = Math.min(Math.max(info.screenY - 24, 76), maxY);

  return (
    <div
      className="elevation-popup"
      style={{ left: `${left}px`, top: `${top}px` }}
      role="status"
      aria-label="クリック地点の海抜標高"
    >
      <div className="elevation-popup-header">
        <div className="elevation-title-wrap">
          <Mountain size={15} className="elevation-icon" />
          <span>
            <RubyText text={t('elevTitle')} />
          </span>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="標高ポップアップを閉じる"
        >
          <X size={14} />
        </button>
      </div>

      <div className="elevation-value-row">
        {info.status === 'loading' ? (
          <div className="elevation-loading">
            <Loader2 size={15} className="spin-icon" />
            <span>海抜標高を算出中...</span>
          </div>
        ) : info.elevationMeters !== null ? (
          <>
            <span className="elevation-number">
              {info.elevationMeters.toFixed(1)}
            </span>
            <span className="elevation-unit">m（海抜）</span>
            <span
              className={`reliability-badge is-${info.reliability}`}
              style={{ marginLeft: 'auto' }}
            >
              {info.reliability === 'verified' ? '公式実データ' : '推定値'}
            </span>
          </>
        ) : (
          <span className="elevation-na">データなし（海域等）</span>
        )}
      </div>

      <div className="elevation-coords">
        緯度 {info.latitude.toFixed(5)} / 経度 {info.longitude.toFixed(5)}
      </div>

      {info.hint && <p className="elevation-hint">{info.hint}</p>}

      {info.sourceLabel && (
        <div className="elevation-source">出典: {info.sourceLabel}</div>
      )}

      <div className="elevation-actions-row">
        <button
          type="button"
          className="elevation-pin-btn"
          onClick={() => onDiagnoseHere(info.longitude, info.latitude)}
        >
          <ShieldCheck size={13} />
          <span>
            <RubyText text={t('elevDiagnose')} />
          </span>
        </button>
        <button
          type="button"
          className="elevation-pin-btn is-secondary"
          onClick={() => onAddPinHere(info.longitude, info.latitude)}
        >
          <MapPin size={13} />
          <span>
            <RubyText text={t('elevAddPin')} />
          </span>
        </button>
      </div>
    </div>
  );
}
