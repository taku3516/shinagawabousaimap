import {
  BookOpen,
  ChevronsDown,
  ChevronsUp,
  ClipboardCheck,
  Compass,
  Eye,
  EyeOff,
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
  type ShinagawaJmaAlertState,
} from '../../core/jmaWarningService';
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
  onSelectTown,
  onDiagnoseTown,
}: LayerPanelProps) {
  const [collapsed, setCollapsed] = useState<boolean>(loadInitialCollapsed);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    loadInitialExpandedIds
  );
  const [panelMode, setPanelMode] = useState<PanelMode>('layers');
  const [selectedCategory, setSelectedCategory] = useState<
    LayerCategory | 'all'
  >('all');
  const [query, setQuery] = useState('');
  const [jmaAlert, setJmaAlert] = useState<ShinagawaJmaAlertState | null>(null);

  useEffect(() => {
    let active = true;
    void fetchShinagawaJmaWarnings().then((state) => {
      if (active && state) setJmaAlert(state);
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

  const filteredStates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return states.filter((s) => {
      if (selectedCategory !== 'all' && s.layer.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        s.layer.name.toLowerCase().includes(q) ||
        (s.layer.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [states, selectedCategory, query]);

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
            <h1>{APP_META.title}</h1>
            <span className="brand-sub">{APP_META.subtitle}</span>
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

      {jmaAlert && (
        <a
          href={jmaAlert.officialUrl}
          target="_blank"
          rel="noreferrer"
          className={`jma-live-banner is-${jmaAlert.highestSeverity}`}
          title="気象庁公式 品川区の気象警報・注意報ページを開く"
        >
          <span className="jma-live-dot" />
          <span className="jma-live-text">
            {jmaAlert.items.length === 0
              ? '気象庁ライブ（品川区）：発表中の警報・注意報なし'
              : `気象庁ライブ（品川区）：${jmaAlert.items.map((i) => i.label).join('・')}`}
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
            <span>レイヤー ({activeCount})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelMode === 'chokai'}
            className={`mode-tab ${panelMode === 'chokai' ? 'is-active' : ''}`}
            onClick={() => setPanelMode('chokai')}
          >
            <Users size={13} />
            <span>地域</span>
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
              ピン ({visiblePinCount}/{pins.length})
            </span>
          </button>
        </div>
      </div>

      {panelMode === 'layers' ? (
        <>
          <div className="scenario-preset-bar" aria-label="災害シナリオ別おすすめ表示">
            <div className="scenario-preset-label">
              <Sparkles size={11} />
              <span>目的別ワンタップ表示</span>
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
                  {preset.label}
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
              placeholder="レイヤーを検索（例: 高潮, 避難所）"
            />
          </div>

          <div className="category-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              className={`cat-tab ${selectedCategory === 'all' ? 'is-active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              すべて
            </button>
            {CATEGORY_META.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat.id}
                className={`cat-tab ${selectedCategory === cat.id ? 'is-active' : ''}`}
                style={{ '--cat-color': cat.accentColor } as React.CSSProperties}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>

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
                <span>すべて表示</span>
              </button>
              <button
                type="button"
                className="bulk-action-btn"
                disabled={allFilteredDisabled}
                onClick={() => onSetManyEnabled(filteredIds, false)}
                title={`表示中の ${filteredIds.length} 件のレイヤーをすべて非表示`}
              >
                <EyeOff size={12} />
                <span>すべて非表示</span>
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
                <span>すべて開く</span>
              </button>
              <button
                type="button"
                className="bulk-action-btn"
                disabled={allFilteredCollapsed}
                onClick={handleCollapseAll}
                title={`表示中の ${filteredIds.length} 件の詳細パネルをすべて閉じる`}
              >
                <ChevronsUp size={12} />
                <span>すべて閉じる</span>
              </button>
            </div>
          </div>

          <div className="layer-list">
            {filteredStates.length === 0 ? (
              <div className="empty-state">
                該当するレイヤーが見つかりません。
              </div>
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
        </>
      ) : panelMode === 'chokai' ? (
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
      ) : (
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
      )}
    </aside>
  );
}
