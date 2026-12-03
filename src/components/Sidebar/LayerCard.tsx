import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { CATEGORY_META } from '../../config/appConfig';
import { RubyText } from '../../core/i18n';
import type { DataReliability, LayerRuntimeState } from '../../core/types';
import { DynamicControls } from './DynamicControls';

interface LayerCardProps {
  state: LayerRuntimeState;
  expanded: boolean;
  onToggleExpand: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
  onParamChange: (id: string, key: string, value: unknown) => void;
}

const RELIABILITY_LABEL: Record<DataReliability, string> = {
  verified: '公式実データ',
  estimated: '参考・推定値',
  mock: '仮モック',
};

export function LayerCard({
  state,
  expanded,
  onToggleExpand,
  onToggle,
  onParamChange,
}: LayerCardProps) {
  const { layer, enabled, status, errorMessage, params } = state;

  const categoryInfo = CATEGORY_META.find((c) => c.id === layer.category);
  const accent = categoryInfo?.accentColor ?? '#38bdf8';
  const { provenance } = layer;

  const handleToggle = () => {
    // 非表示から表示に変更しても詳細パネルは自動で開かない
    onToggle(layer.id, !enabled);
  };

  return (
    <div
      className={`layer-card ${enabled ? 'is-enabled' : ''}`}
      style={{ '--layer-accent': accent } as React.CSSProperties}
    >
      <div className="layer-card-header">
        <button
          type="button"
          className="layer-expand-btn"
          onClick={() => onToggleExpand(layer.id)}
          aria-label="詳細を開閉"
        >
          {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>

        <div
          className="layer-title-area"
          onClick={() => onToggleExpand(layer.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onToggleExpand(layer.id);
          }}
        >
          <div className="layer-name-row">
            <span className="layer-name">
              <RubyText text={layer.name} />
            </span>
            {status === 'loading' && (
              <Loader2 size={14} className="spin-icon" aria-label="読み込み中" />
            )}
          </div>
          <div className="layer-badge-row">
            {categoryInfo && (
              <span className="layer-category-badge">
                {categoryInfo.shortLabel}
              </span>
            )}
            <span
              className={`reliability-badge is-${provenance.dataReliability}`}
              title={`データ区分: ${RELIABILITY_LABEL[provenance.dataReliability]}（${provenance.sourceTitle}）`}
            >
              {RELIABILITY_LABEL[provenance.dataReliability]}
            </span>
          </div>
        </div>

        <label
          className="switch-wrap"
          title={enabled ? '非表示にする' : '表示する'}
        >
          <input
            type="checkbox"
            checked={enabled}
            onChange={handleToggle}
            disabled={status === 'loading'}
          />
          <span className="switch-slider" />
        </label>
      </div>

      {status === 'error' && errorMessage && (
        <div className="layer-error-banner">
          <AlertCircle size={14} />
          <span>{errorMessage}</span>
        </div>
      )}

      {expanded && (
        <div className="layer-card-body">
          {layer.description && (
            <p className="layer-description">
              <RubyText text={layer.description} />
            </p>
          )}

          {enabled && layer.controls && layer.controls.length > 0 && (
            <DynamicControls
              controls={layer.controls}
              params={params}
              onChange={(key, value) => onParamChange(layer.id, key, value)}
            />
          )}

          {layer.legend && layer.legend.length > 0 && (
            <div className="layer-legend">
              <div className="legend-title">凡例</div>
              <div className="legend-list">
                {layer.legend.map((item) => (
                  <div key={item.label} className="legend-item">
                    <span
                      className="legend-swatch"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div
            className={`provenance-box is-${provenance.dataReliability}`}
          >
            <div className="provenance-header">
              <span
                className={`reliability-badge is-${provenance.dataReliability}`}
              >
                {RELIABILITY_LABEL[provenance.dataReliability]}
              </span>
              {provenance.sourceUrl ? (
                <a
                  href={provenance.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="provenance-link"
                >
                  <span>{provenance.sourceTitle}</span>
                  <ExternalLink size={11} />
                </a>
              ) : (
                <span className="provenance-title">
                  {provenance.sourceTitle}
                </span>
              )}
            </div>
            {provenance.dataNote && (
              <p className="provenance-note">{provenance.dataNote}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
