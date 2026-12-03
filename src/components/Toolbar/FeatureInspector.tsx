import { ExternalLink, Eye, Info, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { RubyText } from '../../core/i18n';
import type { PickedFeatureInfo } from '../../core/types';
import type { VerticalEvacVisualState } from '../../core/verticalEvacRenderer';
import { VerticalEvacPanel } from './VerticalEvacPanel';

interface FeatureInspectorProps {
  feature: PickedFeatureInfo | null;
  isGroundViewActive: boolean;
  onClose: () => void;
  onFlyToGroundView: (longitude: number, latitude: number) => void;
  onExitGroundView: () => void;
  onDiagnoseTarget?: (longitude: number, latitude: number, label: string) => void;
  onRenderVerticalEvac?: (state: VerticalEvacVisualState) => void;
  onAnimateVerticalEvac?: (
    state: VerticalEvacVisualState,
    onProgress: (depth: number) => void,
    onComplete: () => void
  ) => void;
  onClearVerticalEvac?: () => void;
  onOpenSubsidyDiagnosis?: () => void;
}

export function FeatureInspector({
  feature,
  isGroundViewActive,
  onClose,
  onFlyToGroundView,
  onExitGroundView,
  onDiagnoseTarget,
  onRenderVerticalEvac,
  onAnimateVerticalEvac,
  onClearVerticalEvac,
  onOpenSubsidyDiagnosis,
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
            <h3>
              <RubyText text={feature.title} />
            </h3>
            {feature.subtitle && (
              <span className="inspector-subtitle">
                <RubyText text={feature.subtitle} />
              </span>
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

      {feature.buildingFloodProfile &&
        feature.pickedPosition &&
        onRenderVerticalEvac &&
        onAnimateVerticalEvac &&
        onClearVerticalEvac && (
          <VerticalEvacPanel
            profile={feature.buildingFloodProfile}
            position={feature.pickedPosition}
            buildingTitle={feature.title}
            onRenderVisual={onRenderVerticalEvac}
            onAnimateRise={onAnimateVerticalEvac}
            onClearVisual={onClearVerticalEvac}
            onOpenSubsidyDiagnosis={onOpenSubsidyDiagnosis}
          />
        )}

      {!feature.groundViewTarget && feature.pickedPosition && onDiagnoseTarget && (
        <div className="inspector-action-bar">
          <button
            type="button"
            className="ground-view-btn"
            onClick={() =>
              onDiagnoseTarget(
                feature.pickedPosition!.longitude,
                feature.pickedPosition!.latitude,
                feature.title
              )
            }
          >
            <ShieldCheck size={15} />
            <span>この建物の総合防災カルテを診断</span>
          </button>
        </div>
      )}

      {feature.groundViewTarget && (
        <div className="inspector-action-bar">
          {onDiagnoseTarget && (
            <button
              type="button"
              className="ground-view-btn"
              onClick={() =>
                onDiagnoseTarget(
                  feature.groundViewTarget!.longitude,
                  feature.groundViewTarget!.latitude,
                  feature.title
                )
              }
            >
              <ShieldCheck size={15} />
              <span>この地点の総合防災カルテを診断</span>
            </button>
          )}
          <button
            type="button"
            className={onDiagnoseTarget ? 'ground-view-exit-btn' : 'ground-view-btn'}
            onClick={() =>
              onFlyToGroundView(
                feature.groundViewTarget!.longitude,
                feature.groundViewTarget!.latitude
              )
            }
          >
            <Eye size={15} />
            <span>地上視点（歩行目線）へ移動</span>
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
                <dt>
                  <RubyText text={prop.key} />
                </dt>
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
                    <RubyText text={prop.value} />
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
