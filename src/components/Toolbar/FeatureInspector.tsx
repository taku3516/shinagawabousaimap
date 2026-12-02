import { ExternalLink, Eye, Info, RotateCcw, X } from 'lucide-react';
import type { PickedFeatureInfo } from '../../core/types';

interface FeatureInspectorProps {
  feature: PickedFeatureInfo | null;
  isGroundViewActive: boolean;
  onClose: () => void;
  onFlyToGroundView: (longitude: number, latitude: number) => void;
  onExitGroundView: () => void;
}

export function FeatureInspector({
  feature,
  isGroundViewActive,
  onClose,
  onFlyToGroundView,
  onExitGroundView,
}: FeatureInspectorProps) {
  if (!feature) return null;

  return (
    <section
      className="feature-inspector"
      aria-label="選択地物の詳細情報"
    >
      <div className="inspector-header">
        <div className="inspector-title-group">
          <Info size={16} className="inspector-icon" />
          <div>
            <h3>{feature.title}</h3>
            {feature.subtitle && (
              <span className="inspector-subtitle">{feature.subtitle}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="閉じる"
        >
          <X size={16} />
        </button>
      </div>

      {feature.groundViewTarget && (
        <div className="inspector-action-bar">
          <button
            type="button"
            className="ground-view-btn"
            onClick={() =>
              onFlyToGroundView(
                feature.groundViewTarget!.longitude,
                feature.groundViewTarget!.latitude
              )
            }
          >
            <Eye size={15} />
            <span>この避難所の地上視点へ移動</span>
          </button>

          {isGroundViewActive && (
            <button
              type="button"
              className="ground-view-exit-btn"
              onClick={onExitGroundView}
            >
              <RotateCcw size={13} />
              <span>俯瞰視点に戻る</span>
            </button>
          )}
        </div>
      )}

      {feature.properties.length > 0 ? (
        <dl className="inspector-props">
          {feature.properties.map((prop) => {
            const isUrl = /^https?:\/\/\S+$/i.test(prop.value.trim());
            return (
              <div key={prop.key} className="inspector-prop-row">
                <dt>{prop.key}</dt>
                <dd>
                  {isUrl ? (
                    <a
                      href={prop.value.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inspector-link"
                    >
                      <span>公式ページを開く</span>
                      <ExternalLink size={12} />
                    </a>
                  ) : (
                    prop.value
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className="inspector-empty">詳細属性データはありません。</p>
      )}
    </section>
  );
}
