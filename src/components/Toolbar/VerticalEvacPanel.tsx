import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Droplets,
  ExternalLink,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { SHINAGAWA_HAZARD_MAP_URL } from '../../config/appConfig';
import type { BuildingFloodProfile } from '../../core/types';
import type { VerticalEvacVisualState } from '../../core/verticalEvacRenderer';

interface VerticalEvacPanelProps {
  profile: BuildingFloodProfile;
  position: { longitude: number; latitude: number };
  buildingTitle: string;
  onRenderVisual: (state: VerticalEvacVisualState) => void;
  onAnimateRise: (
    state: VerticalEvacVisualState,
    onProgress: (depth: number) => void,
    onComplete: () => void
  ) => void;
  onClearVisual: () => void;
  onOpenSubsidyDiagnosis?: () => void;
}

/** 階数から床面高さ目安（m）を算出（1F=0.5m、以降+3.0m/階） */
function estimateFloorElevation(floor: number): number {
  return Math.max(0.5, (floor - 1) * 3.0 + 0.5);
}

export function VerticalEvacPanel({
  profile,
  position,
  onRenderVisual,
  onAnimateRise,
  onClearVisual,
  onOpenSubsidyDiagnosis,
}: VerticalEvacPanelProps) {
  const defaultHazard: 'flood' | 'hightide' =
    (profile.highTideMaxMeters ?? -1) > (profile.floodMaxMeters ?? -1)
      ? 'hightide'
      : 'flood';
  const maxFloor = Math.min(45, Math.max(2, profile.storiesAboveGround ?? 5));

  const [hazardType, setHazardType] = useState<'flood' | 'hightide'>(
    defaultHazard
  );
  const [floor, setFloor] = useState<number>(1);
  const [animating, setAnimating] = useState(false);
  const [currentDepth, setCurrentDepth] = useState<number | null>(null);
  const [visualActive, setVisualActive] = useState(false);

  // 別建物を選択したら初期化
  useEffect(() => {
    setHazardType(defaultHazard);
    setFloor(1);
    setAnimating(false);
    setCurrentDepth(null);
    setVisualActive(false);
    onClearVisual();
  }, [position.longitude, position.latitude, profile, defaultHazard, onClearVisual]);

  const targetDepth =
    hazardType === 'hightide'
      ? profile.highTideMaxMeters
      : profile.floodMaxMeters;
  const depthLabel =
    hazardType === 'hightide'
      ? profile.highTideDepthLabel
      : profile.floodDepthLabel;
  const floorHeight = estimateFloorElevation(floor);
  const hasFloodDepth = targetDepth !== null && targetDepth > 0;
  const isSubmerged = hasFloodDepth && targetDepth >= floorHeight;
  const isHighFloorIsolationRisk = !isSubmerged && hasFloodDepth && floor >= 4;
  const safeMinFloor =
    hasFloodDepth ? Math.ceil((targetDepth - 0.5) / 3.0) + 1 : 1;
  const canVerticalEvacInBuilding =
    profile.storiesAboveGround !== null &&
    profile.storiesAboveGround >= safeMinFloor;

  const buildVisualState = (depth: number): VerticalEvacVisualState => {
    return {
      longitude: position.longitude,
      latitude: position.latitude,
      waterDepthMeters: depth,
      floorHeightMeters: floorHeight,
      floorNumber: floor,
      isSubmerged: depth > 0 && depth >= floorHeight,
      hazardType,
    };
  };

  const handleFloorOrHazardChange = (
    nextFloor: number,
    nextHazard: 'flood' | 'hightide'
  ) => {
    setFloor(nextFloor);
    setHazardType(nextHazard);
    if (visualActive) {
      const nextDepth =
        nextHazard === 'hightide'
          ? profile.highTideMaxMeters
          : profile.floodMaxMeters;
      if (nextDepth === null || animating) {
        handleClear();
        return;
      }
      const nextFloorH = estimateFloorElevation(nextFloor);
      onRenderVisual({
        longitude: position.longitude,
        latitude: position.latitude,
        waterDepthMeters: nextDepth,
        floorHeightMeters: nextFloorH,
        floorNumber: nextFloor,
        isSubmerged: nextDepth > 0 && nextDepth >= nextFloorH,
        hazardType: nextHazard,
      });
      setCurrentDepth(nextDepth);
    }
  };

  const handlePlayAnimation = () => {
    if (targetDepth === null) return;
    if (targetDepth === 0) {
      setVisualActive(true);
      onRenderVisual(buildVisualState(0));
      return;
    }
    setVisualActive(true);
    setAnimating(true);
    setCurrentDepth(0);
    onAnimateRise(
      buildVisualState(targetDepth),
      (d) => setCurrentDepth(d),
      () => {
        setAnimating(false);
        setCurrentDepth(targetDepth);
      }
    );
  };

  const handleClear = () => {
    setAnimating(false);
    setVisualActive(false);
    setCurrentDepth(null);
    onClearVisual();
  };

  return (
    <div className="vertical-evac-box">
      <div className="vertical-evac-header">
        <Building2 size={14} />
        <span>3D 自宅階数×浸水・垂直避難チェッカー</span>
      </div>

      <div className="vertical-evac-meta">
        <span>
          建物高さ:{' '}
          <strong>
            {profile.buildingHeightMeters !== null
              ? `${profile.buildingHeightMeters.toFixed(1)}m`
              : '不明'}
          </strong>
        </span>
        <span>
          階数:{' '}
          <strong>
            {profile.storiesAboveGround !== null
              ? `${profile.storiesAboveGround}階${profile.storiesEstimated ? '（高さ換算目安）' : ''}`
              : '不明'}
          </strong>
        </span>
      </div>

      <div className="vertical-evac-controls">
        <div className="vertical-evac-toggle-row">
          <button
            type="button"
            className={`ve-tab ${hazardType === 'flood' ? 'is-active' : ''}`}
            onClick={() => handleFloorOrHazardChange(floor, 'flood')}
          >
            洪水L2（{profile.floodMaxMeters ? `最大${profile.floodMaxMeters}m` : profile.floodDepthLabel}）
          </button>
          <button
            type="button"
            className={`ve-tab ${hazardType === 'hightide' ? 'is-active' : ''}`}
            onClick={() => handleFloorOrHazardChange(floor, 'hightide')}
          >
            高潮R6（{profile.highTideMaxMeters ? `最大${profile.highTideMaxMeters}m` : profile.highTideDepthLabel}）
          </button>
        </div>

        <label className="ve-floor-field">
          <span>
            お住まいの階数：<strong>{floor}階</strong>（床面目安 約{floorHeight.toFixed(1)}m）
          </span>
          <input
            type="range"
            min={1}
            max={maxFloor}
            step={1}
            value={floor}
            onChange={(e) =>
              handleFloorOrHazardChange(Number(e.target.value), hazardType)
            }
          />
        </label>

        {targetDepth !== null && (
          <div className="ve-action-row">
            <button
              type="button"
              className="ve-play-btn"
              onClick={handlePlayAnimation}
              disabled={animating}
            >
              <Play size={13} />
              <span>
                {animating
                  ? `3D水位上昇中 (${(currentDepth ?? 0).toFixed(1)}m)`
                  : hasFloodDepth
                  ? '3D浸水シミュレーション再生'
                  : '3D居住階マーカーを表示'}
              </span>
            </button>
            {visualActive && (
              <button
                type="button"
                className="ve-clear-btn"
                onClick={handleClear}
                title="3D水面シミュレーション表示を消去"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 判定結果バナー */}
      {hazardType === 'flood' && hasFloodDepth && profile.floodDataIncomplete && (
        <div className="ve-verdict is-caution">
          <AlertTriangle size={15} />
          <div>一部の河川のデータが欠損しています。以下の浸水深は確認できたデータの範囲です。</div>
        </div>
      )}
      {targetDepth === null ? (
        <div className="ve-verdict is-caution">
          <AlertTriangle size={15} />
          <div>
            <strong>浸水データ欠損のため判定できません</strong>
            <p>
              想定区域と浸水深は
              <a href={SHINAGAWA_HAZARD_MAP_URL} target="_blank" rel="noreferrer">
                品川区公式ハザードマップ
              </a>
              でご確認ください。
            </p>
          </div>
        </div>
      ) : targetDepth === 0 ? (
        <div className="ve-verdict is-safe">
          <CheckCircle2 size={15} />
          <div>
            <strong>PLATEAU公式データ上、{hazardType === 'hightide' ? '高潮' : '河川洪水L2'}の浸水想定区域外です</strong>
            <p>
              ただし局地的な豪雨による「内水氾濫（雨水出水）」は別途、品川区公式ハザードマップもご確認ください。
            </p>
          </div>
        </div>
      ) : isSubmerged ? (
        <div className="ve-verdict is-danger">
          <AlertTriangle size={15} />
          <div>
            <strong>
              {floor}階は浸水到達リスクあり（公式想定: {depthLabel}）
            </strong>
            <p>
              {canVerticalEvacInBuilding
                ? `この建物の${safeMinFloor}階以上への「垂直避難」または警戒レベル3〜4での早めの立退き避難が必要です。`
                : `建物全体が浸水深を下回る恐れがあるため、警戒レベル3〜4の段階で指定避難所へ早めの「立退き避難」が必要です。`}
            </p>
          </div>
        </div>
      ) : isHighFloorIsolationRisk ? (
        <div className="ve-verdict is-caution">
          <Droplets size={15} />
          <div>
            <strong>
              {floor}階は浸水を免れますが「高層階孤立」に要注意
            </strong>
            <p>
              周囲は最大{targetDepth}m浸水想定（{depthLabel}）。1階・地下の受変電設備水没により<strong>停電・断水・エレベーター停止</strong>が数日続く恐れがあります。7日分の飲料水・携帯トイレ備蓄と最寄り給水ステーション確認を！
            </p>
          </div>
        </div>
      ) : (
        <div className="ve-verdict is-safe">
          <ShieldCheck size={15} />
          <div>
            <strong>
              {floor}階は想定浸水深（{depthLabel}）より上で垂直避難が可能
            </strong>
            <p>
              ただし1階部分の浸水による停電・断水・外出困難に備え、水・食料・携帯トイレの在宅備蓄と、建物入口への止水対策をご確認ください。
            </p>
          </div>
        </div>
      )}

      {hasFloodDepth && (
        <div className="ve-subsidy-hint">
          <span>
            💡 浸水想定区域の建物は品川区「止水板設置等助成（個人上限100万円・法人上限150万円）」等の対象になる場合があります。
          </span>
          <div className="ve-subsidy-links">
            {onOpenSubsidyDiagnosis && (
              <button
                type="button"
                className="ve-link-btn"
                onClick={onOpenSubsidyDiagnosis}
              >
                都×区 補助金診断を開く
              </button>
            )}
            <a
              href="https://www.city.shinagawa.tokyo.jp/PC/kankyo/gesuidou/shisui/1010647.html"
              target="_blank"
              rel="noreferrer"
              className="ve-link-ext"
            >
              品川区 止水板助成 <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      <div className="ve-source-note">
        出典：国土交通省 Project PLATEAU 2025年度版 品川区建築物モデル（{profile.floodSourceLabel} / 東京都高潮令和6年版）
      </div>
    </div>
  );
}
