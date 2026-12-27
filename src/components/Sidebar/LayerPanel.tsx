import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  ChevronsDown,
  ChevronsUp,
  ClipboardCheck,
  Compass,
  Eye,
  EyeOff,
  Globe,
  Layers,
  Map as MapIcon,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  APP_META,
  BASE_MAP_OPTIONS,
  CAMERA_PRESETS,
  CATEGORY_META,
  SCENARIO_PRESETS,
  type ScenarioPreset,
} from '../../config/appConfig';
import type {
  BaseMapOption,
  CameraPreset,
  LayerCategory,
  LayerRuntimeState,
} from '../../core/types';
import {
  isPinEffectivelyVisible,
  type PinVisibilityPrefs,
  type UserPin,
} from '../../core/userPins';
import type { User } from 'firebase/auth';
import type { SyncStatus } from '../../core/firebaseSync';
import {
  fetchShinagawaJmaWarnings,
  JMA_SHINAGAWA_PAGE_URL,
  type ShinagawaJmaAlertState,
} from '../../core/jmaWarningService';
import { LOCALE_OPTIONS, RubyText, useI18n } from '../../core/i18n';
import { AuthSyncBar } from './AuthSyncBar';
import {
  ChokaiDirectoryPanel,
  type ChochomokuRecord,
  type ChokaiRecord,
} from './ChokaiDirectoryPanel';
import { LayerCard } from './LayerCard';
import { MyPinsPanel, type PendingPinCoords } from './MyPinsPanel';

const SIDEBAR_COLLAPSED_KEY = 'shinagawa-bousai-sidebar-collapsed-v1';
const EXPANDED_CARDS_KEY = 'shinagawa-bousai-expanded-cards-v1';

type PanelMode = 'layers' | 'chokai' | 'pins';
type LayerGroup = 'hazard' | 'spots' | 'boundaries';

/** category が water / earthquake のうち、施設・スポット系に分類するレイヤーID */
const SPOT_LAYER_IDS = new Set<string>([
  'shinagawa-sandbags',
  'water-live-cameras',
  'firefighting-assets',
  'shinagawa-hiyari-hatto',
  'gsi-disaster-lore',
]);

function getLayerGroup(state: LayerRuntimeState): LayerGroup {
  if (state.layer.category === 'base') return 'boundaries';
  if (
    state.layer.category === 'facility' ||
    SPOT_LAYER_IDS.has(state.id)
  ) {
    return 'spots';
  }
  return 'hazard';
}

interface LayerPanelProps {
  states: LayerRuntimeState[];
  activePresetId: string;
  activeBaseMapId: string;
  firebaseEnabled: boolean;
  authUser: User | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  pins: UserPin[];
  pinVisibilityPrefs: PinVisibilityPrefs;
  isPinPlacementMode: boolean;
  pendingPinCoords: PendingPinCoords | null;
  onSelectPreset: (preset: CameraPreset) => void;
  onSelectBaseMap: (option: BaseMapOption) => void;
  onApplyScenarioPreset: (preset: ScenarioPreset) => void;
  onShareView: () => void;
  onOpenPreparedness: () => void;
  onOpenDistrictDashboard: () => void;
  onOpenReferences: () => void;
  onToggle: (id: string, enabled: boolean) => void;
  onSetManyEnabled: (ids: string[], enabled: boolean) => void;
  onParamChange: (id: string, key: string, value: unknown) => void;
  onResetAll: () => void;
  onTogglePinPlacementMode: (next: boolean) => void;
  onSelectAddressLocation: (coords: PendingPinCoords) => void;
  onCancelPendingPin: () => void;
  onSavePin: (
    pin: Omit<UserPin, 'id' | 'createdAt'>,
    editingId?: string
  ) => void;
  onDeletePin: (id: string) => void;
  onTogglePinVisible: (id: string) => void;
  onSetManyPinsVisible: (ids: string[], visible: boolean) => void;
  onToggleTagVisible: (tag: string) => void;
  onToggleGlobalPinsVisible: () => void;
  onImportPins: (pins: UserPin[]) => number;
  onDiagnosePin: (pin: UserPin) => void;
  onFocusPin: (pin: UserPin) => void;
  onGroundViewPin: (pin: UserPin) => void;
  selectedChokaiName: string | null;
  selectedTownName: string | null;
  onSelectChokai: (record: ChokaiRecord) => void;
  onDiagnoseChokai: (record: ChokaiRecord) => void;
  onOpenChokaiDrillSheet?: (record: ChokaiRecord) => void;
  onSelectTown: (record: ChochomokuRecord) => void;
  onDiagnoseTown: (record: ChochomokuRecord) => void;
}

function loadInitialCollapsed(): boolean {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (saved !== null) return saved === 'true';
    return window.innerWidth <= 768;
  } catch {
    return false;
  }
}

function loadInitialExpandedIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(EXPANDED_CARDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function LayerPanel({
  states,
  activePresetId,
  activeBaseMapId,
  firebaseEnabled,
  authUser,
  authLoading,
  syncStatus,
  syncError,
  onSignIn,
  onSignOut,
  pins,
  pinVisibilityPrefs,
  isPinPlacementMode,
  pendingPinCoords,
  onSelectPreset,
  onSelectBaseMap,
  onApplyScenarioPreset,
  onShareView,
  onOpenPreparedness,
  onOpenDistrictDashboard,
  onOpenReferences,
  onToggle,
  onSetManyEnabled,
  onParamChange,
  onResetAll,
  onTogglePinPlacementMode,
  onSelectAddressLocation,
  onCancelPendingPin,
  onSavePin,
  onDeletePin,
  onTogglePinVisible,
  onSetManyPinsVisible,
  onToggleTagVisible,
  onToggleGlobalPinsVisible,
  onImportPins,
  onDiagnosePin,
  onFocusPin,
  onGroundViewPin,
  selectedChokaiName,
  selectedTownName,
  onSelectChokai,
  onDiagnoseChokai,
  onOpenChokaiDrillSheet,
  onSelectTown,
  onDiagnoseTown,
}: LayerPanelProps) {
  const { locale, rubyEnabled, setLocale, setRubyEnabled, t, tScenario } =
    useI18n();
  const [collapsed, setCollapsed] = useState<boolean>(loadInitialCollapsed);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    loadInitialExpandedIds
  );
  const [panelMode, setPanelMode] = useState<PanelMode>('layers');
  const [layerGroup, setLayerGroup] = useState<LayerGroup>('hazard');
  const [selectedCategory, setSelectedCategory] = useState<
    LayerCategory | 'all'
  >('all');
  const [query, setQuery] = useState('');
  const [jmaAlert, setJmaAlert] = useState<ShinagawaJmaAlertState | null>(null);

  useEffect(() => {
    let active = true;
    void fetchShinagawaJmaWarnings().then((state) => {
      if (active) setJmaAlert(state);
    });
    return () => {
      active = false;
    };
  }, []);

  // 標高ポップアップ等からピン追加が開始されたら自動でマイピンタブを開く
  useEffect(() => {
    if (pendingPinCoords) {
      setCollapsed(false);
      setPanelMode('pins');
    }
  }, [pendingPinCoords]);

  const updateCollapsed = (next: boolean) => {
    setCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const handleToggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      try {
        window.localStorage.setItem(
          EXPANDED_CARDS_KEY,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeCount = useMemo(
    () => states.filter((s) => s.enabled).length,
    [states]
  );

  const visiblePinCount = useMemo(
    () =>
      pins.filter((p) => isPinEffectivelyVisible(p, pinVisibilityPrefs)).length,
    [pins, pinVisibilityPrefs]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<LayerGroup, { active: number; total: number }> = {
      hazard: { active: 0, total: 0 },
      spots: { active: 0, total: 0 },
      boundaries: { active: 0, total: 0 },
    };
    for (const s of states) {
      const g = getLayerGroup(s);
      counts[g].total += 1;
      if (s.enabled) counts[g].active += 1;
    }
    return counts;
  }, [states]);

  const filteredStates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return states.filter((s) => {
      if (getLayerGroup(s) !== layerGroup) {
        return false;
      }
      if (
        layerGroup === 'hazard' &&
        selectedCategory !== 'all' &&
        s.layer.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.layer.name.toLowerCase().includes(q) ||
        (s.layer.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [states, layerGroup, selectedCategory, query]);

  const filteredIds = useMemo(
    () => filteredStates.map((s) => s.id),
    [filteredStates]
  );

  const allFilteredEnabled =
    filteredStates.length > 0 && filteredStates.every((s) => s.enabled);
  const allFilteredDisabled =
    filteredStates.length === 0 || filteredStates.every((s) => !s.enabled);
  const allFilteredExpanded =
    filteredStates.length > 0 &&
    filteredStates.every((s) => expandedIds.has(s.id));
  const allFilteredCollapsed =
    filteredStates.length === 0 ||
    filteredStates.every((s) => !expandedIds.has(s.id));

  const persistExpandedIds = (next: Set<string>) => {
    try {
      window.localStorage.setItem(
        EXPANDED_CARDS_KEY,
        JSON.stringify(Array.from(next))
      );
    } catch {
      // ignore
    }
  };

  const handleExpandAll = () => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const id of filteredIds) {
        next.add(id);
      }
      persistExpandedIds(next);
      return next;
    });
  };

  const handleCollapseAll = () => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const id of filteredIds) {
        next.delete(id);
      }
      persistExpandedIds(next);
      return next;
    });
  };

  if (collapsed) {
    return (
      <button
        type="button"
        className="sidebar-reopen-btn"
        onClick={() => updateCollapsed(false)}
        title="メニュー・レイヤーパネルを開く"
      >
        <ShieldAlert size={16} className="sidebar-reopen-brand-icon" />
        <span>
          {APP_META.title} ・ レイヤー ({activeCount}) / ピン ({pins.length})
        </span>
        <PanelLeftOpen size={16} />
      </button>
    );
  }

  return (
    <aside
      className="layer-sidebar"
      aria-label="品川区 3D防災マップ メニュー・レイヤー管理パネル"
    >
      <button
        type="button"
        className="sidebar-sheet-handle"
        onClick={() => updateCollapsed(true)}
        aria-label="パネルを閉じる"
      >
        <span className="sidebar-sheet-handle-bar" />
      </button>

      <div className="sidebar-brand-bar">
        <div className="sidebar-brand-info">
          <div className="brand-logo brand-logo-sm">
            <ShieldAlert size={17} />
          </div>
          <div className="sidebar-brand-text">
            <h1>
              <RubyText text={t('appTitle')} />
            </h1>
            <span className="brand-sub">{t('appSubtitle')}</span>
          </div>
        </div>

        <div className="sidebar-header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenPreparedness}
            title="在宅避難・備蓄診断・警戒レベル発令基準・支援制度"
            aria-label="在宅避難・備蓄診断と警戒レベル発令基準を開く"
          >
            <ClipboardCheck size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenDistrictDashboard}
            title="5大地区・130町丁目 防災カルテ比較ダッシュボード"
            aria-label="5大地区・130町丁目 防災カルテ比較ダッシュボードを開く"
          >
            <BarChart3 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onShareView}
            title="今の視点と表示レイヤーをリンクで共有"
            aria-label="今の画面をリンクで共有"
          >
            <Share2 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenReferences}
            title="公式情報・出典を表示"
            aria-label="公式情報・出典を表示"
          >
            <BookOpen size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onResetAll}
            title="レイヤーと視点を初期表示にリセット"
            aria-label="初期表示にリセット"
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => updateCollapsed(true)}
            title="左パネルを折りたたむ"
            aria-label="左パネルを折りたたむ"
          >
            <PanelLeftClose size={16} />
          </button>
        </div>
      </div>

      {/* 多言語（やさしい日本語・EN・中文・한국어）＆ ルビ（ふりがな）切替バー */}
      <div className="locale-ruby-bar" aria-label="言語とふりがな設定">
        <div className="locale-pills" role="group" aria-label="表示言語">
          <Globe size={12} className="locale-globe-icon" />
          {LOCALE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              className={`locale-pill ${locale === opt.code ? 'is-active' : ''}`}
              onClick={() => setLocale(opt.code)}
              title={opt.label}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>
        {(locale === 'ja' || locale === 'ja-easy') && (
          <button
            type="button"
            className={`ruby-toggle-btn ${rubyEnabled ? 'is-active' : ''}`}
            onClick={() => setRubyEnabled(!rubyEnabled)}
            title="防災用語・地名の漢字にふりがな（ルビ）を表示/非表示"
            aria-pressed={rubyEnabled}
          >
            <span>あ</span>
            <span>{t('rubyLabel')}</span>
          </button>
        )}
      </div>

      {t('emergencyBanner') && (
        <div className="multilang-emergency-bar" role="note">
          <RubyText text={t('emergencyBanner')} />
        </div>
      )}

      {jmaAlert && (
        <a
          href={JMA_SHINAGAWA_PAGE_URL}
          target="_blank"
          rel="noreferrer"
          className={`jma-live-banner is-${jmaAlert.status === 'unavailable' ? 'unavailable' : jmaAlert.highestSeverity}`}
          title="気象庁公式 品川区の気象警報・注意報ページを開く"
        >
          <span className="jma-live-dot" aria-hidden="true" />
          <span className="jma-live-text" role="status">
            {jmaAlert.status === 'unavailable' ? (
              <RubyText text={t('jmaUnavailable')} />
            ) : jmaAlert.items.length === 0 ? (
              <RubyText text={t('jmaNone')} />
            ) : (
              <RubyText
                text={`${t('jmaPrefix')}${jmaAlert.items.map((i) => i.label).join('・')}`}
              />
            )}
          </span>
        </a>
      )}

      <AuthSyncBar
        firebaseEnabled={firebaseEnabled}
        user={authUser}
        authLoading={authLoading}
        syncStatus={syncStatus}
        syncError={syncError}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
      />

      <div className="sidebar-map-controls">
        <label className="sidebar-select-wrap" title="視点プリセットへ移動">
          <Compass size={13} className="sidebar-select-icon" />
          <select
            aria-label="エリア視点プリセット"
            value={activePresetId}
            onChange={(e) => {
              const found = CAMERA_PRESETS.find((p) => p.id === e.target.value);
              if (found) onSelectPreset(found);
            }}
          >
            {CAMERA_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                視点: {preset.label}
              </option>
            ))}
          </select>
        </label>

        <label className="sidebar-select-wrap" title="背景地図を切り替え">
          <MapIcon size={13} className="sidebar-select-icon" />
          <select
            aria-label="ベースマップ選択"
            value={activeBaseMapId}
            onChange={(e) => {
              const found = BASE_MAP_OPTIONS.find(
                (b) => b.id === e.target.value
              );
              if (found) onSelectBaseMap(found);
            }}
          >
            {BASE_MAP_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                地図: {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="sidebar-header">
        <div className="sidebar-mode-tabs sidebar-mode-tabs-full" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={panelMode === 'layers'}
            className={`mode-tab ${panelMode === 'layers' ? 'is-active' : ''}`}
            onClick={() => setPanelMode('layers')}
          >
            <Layers size={13} />
            <span>
              {t('tabLayers')} ({activeCount})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelMode === 'chokai'}
            className={`mode-tab ${panelMode === 'chokai' ? 'is-active' : ''}`}
            onClick={() => setPanelMode('chokai')}
          >
            <Users size={13} />
            <span>
              <RubyText text={t('tabRegion')} />
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelMode === 'pins'}
            className={`mode-tab ${panelMode === 'pins' ? 'is-active' : ''}`}
            onClick={() => setPanelMode('pins')}
          >
            <MapPin size={13} />
            <span>
              {t('tabPins')} ({visiblePinCount}/{pins.length})
            </span>
          </button>
        </div>
      </div>

      {panelMode === 'layers' ? (
        <>
          <div className="sidebar-submode-bar">
            <div
              className="sidebar-mode-tabs sidebar-mode-tabs-full"
              role="tablist"
              aria-label="レイヤー分類"
            >
              <button
                type="button"
                role="tab"
                aria-selected={layerGroup === 'hazard'}
                className={`mode-tab ${layerGroup === 'hazard' ? 'is-active' : ''}`}
                onClick={() => {
                  setLayerGroup('hazard');
                  setSelectedCategory('all');
                }}
              >
                <AlertTriangle size={12} />
                <span>
                  <RubyText text={t('groupHazard')} /> ({groupCounts.hazard.active}/
                  {groupCounts.hazard.total})
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={layerGroup === 'spots'}
                className={`mode-tab ${layerGroup === 'spots' ? 'is-active' : ''}`}
                onClick={() => {
                  setLayerGroup('spots');
                  setSelectedCategory('all');
                }}
              >
                <Building2 size={12} />
                <span>
                  <RubyText text={t('groupSpots')} /> ({groupCounts.spots.active}/
                  {groupCounts.spots.total})
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={layerGroup === 'boundaries'}
                className={`mode-tab ${layerGroup === 'boundaries' ? 'is-active' : ''}`}
                onClick={() => {
                  setLayerGroup('boundaries');
                  setSelectedCategory('all');
                }}
              >
                <MapIcon size={12} />
                <span>
                  <RubyText text={t('groupBoundaries')} /> (
                  {groupCounts.boundaries.active}/{groupCounts.boundaries.total})
                </span>
              </button>
            </div>
          </div>

          {/* PC ではここから下だけがスクロールする */}
          <div className="sidebar-scroll">
            <div className="scenario-preset-bar" aria-label="災害シナリオ別おすすめ表示">
              <div className="scenario-preset-label">
                <Sparkles size={11} />
                <span>
                  <RubyText text={t('presetTitle')} />
                </span>
              </div>
              <div className="scenario-preset-grid">
                {SCENARIO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="scenario-preset-btn"
                    onClick={() => onApplyScenarioPreset(preset)}
                    title={preset.description}
                  >
                    <RubyText text={tScenario(preset.id, preset.label)} />
                  </button>
                ))}
              </div>
            </div>

            <div className="sidebar-search">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  layerGroup === 'hazard'
                    ? t('searchHazard')
                    : layerGroup === 'spots'
                    ? t('searchSpots')
                    : t('searchBoundaries')
                }
              />
            </div>

            {layerGroup === 'hazard' && (
              <div className="category-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'all'}
                  className={`cat-tab ${selectedCategory === 'all' ? 'is-active' : ''}`}
                  onClick={() => setSelectedCategory('all')}
                >
                  {t('catAll')}
                </button>
                {CATEGORY_META.filter(
                  (cat) =>
                    cat.id === 'water' ||
                    cat.id === 'earthquake' ||
                    cat.id === 'landslide'
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === cat.id}
                    className={`cat-tab ${selectedCategory === cat.id ? 'is-active' : ''}`}
                    style={{ '--cat-color': cat.accentColor } as React.CSSProperties}
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    <RubyText
                      text={
                        cat.id === 'water'
                          ? t('catWater')
                          : cat.id === 'earthquake'
                          ? t('catEarthquake')
                          : t('catLandslide')
                      }
                    />
                  </button>
                ))}
              </div>
            )}

            <div
              className="layer-bulk-actions"
              aria-label="レイヤー一括操作"
            >
              <div className="bulk-action-group">
                <button
                  type="button"
                  className="bulk-action-btn"
                  disabled={allFilteredEnabled || filteredIds.length === 0}
                  onClick={() => onSetManyEnabled(filteredIds, true)}
                  title={`表示中の ${filteredIds.length} 件のレイヤーをすべて表示`}
                >
                  <Eye size={12} />
                  <span>
                    <RubyText text={t('showAll')} />
                  </span>
                </button>
                <button
                  type="button"
                  className="bulk-action-btn"
                  disabled={allFilteredDisabled}
                  onClick={() => onSetManyEnabled(filteredIds, false)}
                  title={`表示中の ${filteredIds.length} 件のレイヤーをすべて非表示`}
                >
                  <EyeOff size={12} />
                  <span>
                    <RubyText text={t('hideAll')} />
                  </span>
                </button>
              </div>
              <div className="bulk-action-group">
                <button
                  type="button"
                  className="bulk-action-btn"
                  disabled={allFilteredExpanded || filteredIds.length === 0}
                  onClick={handleExpandAll}
                  title={`表示中の ${filteredIds.length} 件の詳細パネルをすべて開く`}
                >
                  <ChevronsDown size={12} />
                  <span>
                    <RubyText text={t('expandAll')} />
                  </span>
                </button>
                <button
                  type="button"
                  className="bulk-action-btn"
                  disabled={allFilteredCollapsed}
                  onClick={handleCollapseAll}
                  title={`表示中の ${filteredIds.length} 件の詳細パネルをすべて閉じる`}
                >
                  <ChevronsUp size={12} />
                  <span>
                    <RubyText text={t('collapseAll')} />
                  </span>
                </button>
              </div>
            </div>

            <div className="layer-list">
              {filteredStates.length === 0 ? (
                <div className="empty-state">{t('noLayersFound')}</div>
              ) : (
                filteredStates.map((state) => (
                  <LayerCard
                    key={state.id}
                    state={state}
                    expanded={expandedIds.has(state.id)}
                    onToggleExpand={handleToggleExpand}
                    onToggle={onToggle}
                    onParamChange={onParamChange}
                  />
                ))
              )}
            </div>
          </div>
        </>
      ) : panelMode === 'chokai' ? (
        <div className="sidebar-scroll">
          <ChokaiDirectoryPanel
            selectedChokaiName={selectedChokaiName}
            selectedTownName={selectedTownName}
            onSelectChokai={(rec) => {
              onSelectChokai(rec);
              if (window.innerWidth <= 768) {
                updateCollapsed(true);
              }
            }}
            onDiagnoseChokai={(rec) => {
              onDiagnoseChokai(rec);
              if (window.innerWidth <= 768) {
                updateCollapsed(true);
              }
            }}
            onOpenDrillSheet={onOpenChokaiDrillSheet}
            onSelectTown={(rec) => {
              onSelectTown(rec);
              if (window.innerWidth <= 768) {
                updateCollapsed(true);
              }
            }}
            onDiagnoseTown={(rec) => {
              onDiagnoseTown(rec);
              if (window.innerWidth <= 768) {
                updateCollapsed(true);
              }
            }}
          />
        </div>
      ) : (
        <div className="sidebar-scroll">
          <MyPinsPanel
            pins={pins}
            visibilityPrefs={pinVisibilityPrefs}
            isPinPlacementMode={isPinPlacementMode}
            pendingCoords={pendingPinCoords}
            onTogglePlacementMode={onTogglePinPlacementMode}
            onSelectAddressLocation={onSelectAddressLocation}
            onCancelPending={onCancelPendingPin}
            onSavePin={onSavePin}
            onDeletePin={onDeletePin}
            onTogglePinVisible={onTogglePinVisible}
            onSetManyPinsVisible={onSetManyPinsVisible}
            onToggleTagVisible={onToggleTagVisible}
            onToggleGlobalVisible={onToggleGlobalPinsVisible}
            onImportPins={onImportPins}
            onDiagnosePin={onDiagnosePin}
            onFocusPin={onFocusPin}
            onGroundViewPin={onGroundViewPin}
          />
        </div>
      )}
    </aside>
  );
}
