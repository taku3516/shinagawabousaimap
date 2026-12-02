import { ArrowDownRight, ArrowUpRight, Loader2, RotateCcw, Ruler, X } from 'lucide-react';
import {
  calcMeasureDistanceMeters,
  type MeasurePoint,
} from '../../core/measureRenderer';

interface MeasurePanelProps {
  active: boolean;
  pointA: MeasurePoint | null;
  pointB: MeasurePoint | null;
  onReset: () => void;
  onClose: () => void;
}

export function MeasurePanel({
  active,
  pointA,
  pointB,
  onReset,
  onClose,
}: MeasurePanelProps) {
  if (!active) return null;

  const distanceMeters =
    pointA && pointB ? calcMeasureDistanceMeters(pointA, pointB) : null;
  const walkMinutes =
    distanceMeters !== null ? Math.max(1, Math.ceil(distanceMeters / 70)) : null;

  const elevDiff =
    pointA &&
    pointB &&
    pointA.elevationMeters !== null &&
    pointB.elevationMeters !== null
      ? pointB.elevationMeters - pointA.elevationMeters
      : null;

  return (
    <section
      className="measure-panel"
      aria-label="2点間の距離・標高差計測"
    >
      <div className="measure-header">
        <div className="measure-title">
          <Ruler size={15} className="measure-icon" />
          <span>2点間の距離・標高差チェック</span>
        </div>
        <div className="measure-header-actions">
          {(pointA || pointB) && (
            <button
              type="button"
              className="icon-btn"
              onClick={onReset}
              title="計測をやり直す"
              aria-label="計測をやり直す"
            >
              <RotateCcw size={14} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            title="計測モードを終了"
            aria-label="計測モードを終了"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {!pointA ? (
        <div className="measure-guide">
          地図上の <strong>出発地（A点）</strong> をクリックしてください
        </div>
      ) : !pointB ? (
        <div className="measure-guide">
          出発地 A（海抜{' '}
          {pointA.loadingElevation ? (
            <Loader2 size={11} className="spin-icon" />
          ) : pointA.elevationMeters !== null ? (
            `${pointA.elevationMeters.toFixed(1)}m`
          ) : (
            '---'
          )}
          ）を設定しました。次に <strong>目的地（B点）</strong> をクリックしてください
        </div>
      ) : (
        <div className="measure-result-grid">
          <div className="measure-stat">
            <span className="measure-stat-label">直線距離 / 徒歩目安</span>
            <strong className="measure-stat-value">
              {distanceMeters! >= 1000
                ? `${(distanceMeters! / 1000).toFixed(2)} km`
                : `${distanceMeters} m`}
              <span className="measure-stat-sub">（約{walkMinutes}分）</span>
            </strong>
          </div>

          <div className="measure-stat">
            <span className="measure-stat-label">標高差（A → B）</span>
            {pointA.loadingElevation || pointB.loadingElevation ? (
              <span className="measure-loading">
                <Loader2 size={12} className="spin-icon" /> 標高取得中...
              </span>
            ) : elevDiff !== null ? (
              <strong
                className={`measure-diff ${
                  elevDiff > 0.5
                    ? 'is-up'
                    : elevDiff < -0.5
                    ? 'is-down'
                    : 'is-flat'
                }`}
              >
                {elevDiff >= 0 ? (
                  <ArrowUpRight size={14} />
                ) : (
                  <ArrowDownRight size={14} />
                )}
                <span>
                  {elevDiff >= 0 ? `+${elevDiff.toFixed(1)} m（高い場所へ）` : `${elevDiff.toFixed(1)} m（低い場所へ）`}
                </span>
              </strong>
            ) : (
              <span className="measure-stat-sub">標高データなし</span>
            )}
            <span className="measure-elev-detail">
              A: {pointA.elevationMeters?.toFixed(1) ?? '---'}m → B:{' '}
              {pointB.elevationMeters?.toFixed(1) ?? '---'}m
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
