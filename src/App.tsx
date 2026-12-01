import * as Cesium from 'cesium';
import { Loader2, LocateFixed, MapPin, MapPinOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapCanvas, type MapClickLocation } from './components/MapCanvas';
import { ReferenceModal } from './components/ReferenceModal';
import { LayerPanel } from './components/Sidebar/LayerPanel';
import type { PendingPinCoords } from './components/Sidebar/MyPinsPanel';
import { ElevationPopup } from './components/Toolbar/ElevationPopup';
import { FeatureInspector } from './components/Toolbar/FeatureInspector';
import { BASE_MAP_OPTIONS, CAMERA_PRESETS } from './config/appConfig';
import { LayerManager } from './core/LayerManager';
import {
  CurrentLocationRenderer,
  isWithinShinagawaRoughBounds,
} from './core/currentLocationMarker';
import { fetchElevationAt } from './core/elevationService';
import type {
  BaseMapOption,
  CameraPreset,
  ClickedElevationInfo,
  LayerRuntimeState,
  PickedFeatureInfo,
} from './core/types';
import {
  UserPinRenderer,
  isPinEffectivelyVisible,
  loadPinVisibilityPrefs,
  loadUserPins,
  savePinVisibilityPrefs,
  saveUserPins,
  type PinVisibilityPrefs,
  type UserPin,
} from './core/userPins';
import {
  applyBaseMap,
  flyToGroundView,
  flyToPreset,
} from './core/viewerFactory';
import { createDefaultLayers } from './layers';

interface LocateToast {
  text: string;
  tone: 'info' | 'error';
}

export function App() {
  // 疎結合レイヤーマネージャを初期化し、レジストリの全レイヤーを登録
  const layerManager = useMemo(() => {
    const manager = new LayerManager();
    manager.registerAll(createDefaultLayers());
    return manager;
  }, []);

  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const pinRendererRef = useRef<UserPinRenderer>(new UserPinRenderer());
  const locationRendererRef = useRef<CurrentLocationRenderer>(
    new CurrentLocationRenderer()
  );
  const elevationAbortRef = useRef<AbortController | null>(null);
  const locateToastTimerRef = useRef<number | null>(null);

  const [layerStates, setLayerStates] = useState<LayerRuntimeState[]>(() =>
    layerManager.getStates()
  );
  const [activePresetId, setActivePresetId] = useState(CAMERA_PRESETS[0].id);
  const [activeBaseMapId, setActiveBaseMapId] = useState(BASE_MAP_OPTIONS[0].id);
  const [pickedFeature, setPickedFeature] = useState<PickedFeatureInfo | null>(
    null
  );
  const [clickedElevation, setClickedElevation] =
    useState<ClickedElevationInfo | null>(null);
  const [isGroundViewActive, setIsGroundViewActive] = useState(false);
  const [showReferences, setShowReferences] = useState(false);

  // 現在地ボタン状態
  const [isLocating, setIsLocating] = useState(false);
  const [locateToast, setLocateToast] = useState<LocateToast | null>(null);

  // マイピン状態
  const [userPins, setUserPins] = useState<UserPin[]>(() => loadUserPins());
  const [pinVisibilityPrefs, setPinVisibilityPrefs] =
    useState<PinVisibilityPrefs>(() => loadPinVisibilityPrefs());
  const [isPinPlacementMode, setIsPinPlacementMode] = useState(false);
  const [pendingPinCoords, setPendingPinCoords] =
    useState<PendingPinCoords | null>(null);

  const isPinPlacementModeRef = useRef(isPinPlacementMode);
  isPinPlacementModeRef.current = isPinPlacementMode;

  const visibleUserPins = useMemo(
    () =>
      userPins.filter((p) => isPinEffectivelyVisible(p, pinVisibilityPrefs)),
    [userPins, pinVisibilityPrefs]
  );

  const visibleUserPinsRef = useRef(visibleUserPins);
  visibleUserPinsRef.current = visibleUserPins;

  useEffect(() => {
    return layerManager.subscribe(setLayerStates);
  }, [layerManager]);

  // ピン配列・表示設定変更時に localStorage 保存＆Cesium 3D表示を同期
  useEffect(() => {
    saveUserPins(userPins);
    savePinVisibilityPrefs(pinVisibilityPrefs);
    if (viewerRef.current && !viewerRef.current.isDestroyed()) {
      pinRendererRef.current.sync(viewerRef.current, visibleUserPins);
    }
  }, [userPins, pinVisibilityPrefs, visibleUserPins]);

  useEffect(() => {
    return () => {
      elevationAbortRef.current?.abort();
      if (locateToastTimerRef.current !== null) {
        window.clearTimeout(locateToastTimerRef.current);
      }
      locationRendererRef.current.clear(viewerRef.current);
    };
  }, []);

  const showLocateToast = useCallback((toast: LocateToast) => {
    setLocateToast(toast);
    if (locateToastTimerRef.current !== null) {
      window.clearTimeout(locateToastTimerRef.current);
    }
    locateToastTimerRef.current = window.setTimeout(() => {
      setLocateToast(null);
      locateToastTimerRef.current = null;
    }, 4500);
  }, []);

  const handleLocateMe = useCallback(() => {
    if (!('geolocation' in navigator)) {
      showLocateToast({
        text: 'このブラウザは位置情報取得に対応していません',
        tone: 'error',
      });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { longitude, latitude, accuracy } = pos.coords;
        const viewer = viewerRef.current;
        if (viewer && !viewer.isDestroyed()) {
          locationRendererRef.current.show(viewer, {
            longitude,
            latitude,
            accuracyMeters: accuracy,
          });
          setIsGroundViewActive(false);
          viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(
              longitude,
              latitude - 0.0045,
              650
            ),
            orientation: {
              heading: Cesium.Math.toRadians(0),
              pitch: Cesium.Math.toRadians(-45),
              roll: 0,
            },
            duration: 1.4,
          });
        }
        const inWard = isWithinShinagawaRoughBounds(longitude, latitude);
        showLocateToast({
          text: inWard
            ? `現在地へ移動しました（精度 ±${Math.round(accuracy)}m）`
            : `現在地へ移動しました（品川区外・精度 ±${Math.round(accuracy)}m）`,
          tone: 'info',
        });
      },
      (err) => {
        setIsLocating(false);
        let text = '現在地を取得できませんでした';
        if (err.code === err.PERMISSION_DENIED) {
          text = '位置情報の利用が許可されていません';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          text = '現在地の測位情報を取得できませんでした';
        } else if (err.code === err.TIMEOUT) {
          text = '現在地の取得がタイムアウトしました';
        }
        showLocateToast({ text, tone: 'error' });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  }, [showLocateToast]);

  const handleViewerReady = useCallback((viewer: Cesium.Viewer) => {
    viewerRef.current = viewer;
    pinRendererRef.current.sync(viewer, visibleUserPinsRef.current);
  }, []);

  const handleToggleLayer = useCallback(
    (id: string, enabled: boolean) => {
      void layerManager.setEnabled(id, enabled);
    },
    [layerManager]
  );

  const handleSetManyLayersEnabled = useCallback(
    (ids: string[], enabled: boolean) => {
      void layerManager.setManyEnabled(ids, enabled);
    },
    [layerManager]
  );

  const handleParamChange = useCallback(
    (id: string, key: string, value: unknown) => {
      layerManager.updateParam(id, key, value);
    },
    [layerManager]
  );

  const handleResetAll = useCallback(() => {
    void layerManager.resetAll();
    if (viewerRef.current) {
      flyToPreset(viewerRef.current, CAMERA_PRESETS[0]);
      setActivePresetId(CAMERA_PRESETS[0].id);
    }
    setPickedFeature(null);
    setClickedElevation(null);
    setIsGroundViewActive(false);
  }, [layerManager]);

  const handleSelectPreset = useCallback((preset: CameraPreset) => {
    setActivePresetId(preset.id);
    setIsGroundViewActive(false);
    if (viewerRef.current) {
      flyToPreset(viewerRef.current, preset);
    }
  }, []);

  const handleSelectBaseMap = useCallback((option: BaseMapOption) => {
    setActiveBaseMapId(option.id);
    if (viewerRef.current) {
      applyBaseMap(viewerRef.current, option);
    }
  }, []);

  const handleMapClickLocation = useCallback((loc: MapClickLocation | null) => {
    // マイピン配置モード中はクリック座標をピン作成フォームへ渡す
    if (isPinPlacementModeRef.current && loc) {
      setPendingPinCoords({
        longitude: loc.longitude,
        latitude: loc.latitude,
      });
      setIsPinPlacementMode(false);
      setClickedElevation(null);
      return;
    }

    elevationAbortRef.current?.abort();

    if (!loc) {
      setClickedElevation(null);
      return;
    }

    const controller = new AbortController();
    elevationAbortRef.current = controller;

    setClickedElevation({
      longitude: loc.longitude,
      latitude: loc.latitude,
      screenX: loc.screenX,
      screenY: loc.screenY,
      status: 'loading',
      elevationMeters: null,
      reliability: 'verified',
    });

    void fetchElevationAt(loc.longitude, loc.latitude, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setClickedElevation({
          longitude: loc.longitude,
          latitude: loc.latitude,
          screenX: loc.screenX,
          screenY: loc.screenY,
          status: 'ready',
          elevationMeters: result.elevationMeters,
          sourceLabel: result.sourceLabel,
          reliability: result.reliability,
          hint: result.hint,
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setClickedElevation((prev) =>
          prev
            ? {
                ...prev,
                status: 'error',
                elevationMeters: null,
                sourceLabel: '標高取得エラー',
              }
            : null
        );
      });
  }, []);

  const handleAddPinFromElevation = useCallback(
    (longitude: number, latitude: number) => {
      setClickedElevation(null);
      setPendingPinCoords({ longitude, latitude });
    },
    []
  );

  const handleSavePin = useCallback(
    (pinInput: Omit<UserPin, 'id' | 'createdAt'>, editingId?: string) => {
      if (editingId) {
        setUserPins((prev) =>
          prev.map((p) => (p.id === editingId ? { ...p, ...pinInput } : p))
        );
      } else {
        const created: UserPin = {
          ...pinInput,
          id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date().toISOString(),
        };
        setUserPins((prev) => [created, ...prev]);
      }
      setPendingPinCoords(null);
    },
    []
  );

  const handleDeletePin = useCallback((id: string) => {
    setUserPins((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleTogglePinVisible = useCallback((id: string) => {
    setUserPins((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, visible: p.visible === false ? true : false } : p
      )
    );
  }, []);

  const handleSetManyPinsVisible = useCallback(
    (ids: string[], visible: boolean) => {
      if (ids.length === 0) return;
      const targetSet = new Set(ids);
      setUserPins((prev) =>
        prev.map((p) => (targetSet.has(p.id) ? { ...p, visible } : p))
      );
    },
    []
  );

  const handleToggleTagVisible = useCallback((tag: string) => {
    setPinVisibilityPrefs((prev) => {
      const exists = prev.hiddenTags.includes(tag);
      return {
        ...prev,
        hiddenTags: exists
          ? prev.hiddenTags.filter((t) => t !== tag)
          : [...prev.hiddenTags, tag],
      };
    });
  }, []);

  const handleToggleGlobalPinsVisible = useCallback(() => {
    setPinVisibilityPrefs((prev) => ({
      ...prev,
      globalVisible: !prev.globalVisible,
    }));
  }, []);

  const handleFocusPin = useCallback((pin: UserPin) => {
    setIsGroundViewActive(false);
    if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
    viewerRef.current.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        pin.longitude,
        pin.latitude - 0.0045,
        650
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-42),
        roll: 0,
      },
      duration: 1.2,
    });
  }, []);

  const handleFlyToGroundView = useCallback(
    (longitude: number, latitude: number) => {
      if (!viewerRef.current) return;
      flyToGroundView(viewerRef.current, longitude, latitude);
      setIsGroundViewActive(true);
    },
    []
  );

  const handleGroundViewPin = useCallback(
    (pin: UserPin) => {
      handleFlyToGroundView(pin.longitude, pin.latitude);
    },
    [handleFlyToGroundView]
  );

  const handleExitGroundView = useCallback(() => {
    setIsGroundViewActive(false);
    if (!viewerRef.current) return;
    const preset =
      CAMERA_PRESETS.find((p) => p.id === activePresetId) ?? CAMERA_PRESETS[0];
    flyToPreset(viewerRef.current, preset);
  }, [activePresetId]);

  return (
    <div className={`app-shell ${isPinPlacementMode ? 'is-pin-mode' : ''}`}>
      <MapCanvas
        layerManager={layerManager}
        onViewerReady={handleViewerReady}
        onFeaturePick={setPickedFeature}
        onMapClickLocation={handleMapClickLocation}
      />

      <LayerPanel
        states={layerStates}
        activePresetId={activePresetId}
        activeBaseMapId={activeBaseMapId}
        pins={userPins}
        pinVisibilityPrefs={pinVisibilityPrefs}
        isPinPlacementMode={isPinPlacementMode}
        pendingPinCoords={pendingPinCoords}
        onSelectPreset={handleSelectPreset}
        onSelectBaseMap={handleSelectBaseMap}
        onOpenReferences={() => setShowReferences(true)}
        onToggle={handleToggleLayer}
        onSetManyEnabled={handleSetManyLayersEnabled}
        onParamChange={handleParamChange}
        onResetAll={handleResetAll}
        onTogglePinPlacementMode={setIsPinPlacementMode}
        onCancelPendingPin={() => setPendingPinCoords(null)}
        onSavePin={handleSavePin}
        onDeletePin={handleDeletePin}
        onTogglePinVisible={handleTogglePinVisible}
        onSetManyPinsVisible={handleSetManyPinsVisible}
        onToggleTagVisible={handleToggleTagVisible}
        onToggleGlobalPinsVisible={handleToggleGlobalPinsVisible}
        onFocusPin={handleFocusPin}
        onGroundViewPin={handleGroundViewPin}
      />

      <FeatureInspector
        feature={pickedFeature}
        isGroundViewActive={isGroundViewActive}
        onClose={() => setPickedFeature(null)}
        onFlyToGroundView={handleFlyToGroundView}
        onExitGroundView={handleExitGroundView}
      />

      <ElevationPopup
        info={clickedElevation}
        onClose={() => setClickedElevation(null)}
        onAddPinHere={handleAddPinFromElevation}
      />

      <div className="map-floating-controls">
        {userPins.length > 0 && (
          <button
            type="button"
            className={`floating-circle-btn ${
              pinVisibilityPrefs.globalVisible ? 'is-pins-visible' : 'is-pins-hidden'
            }`}
            onClick={handleToggleGlobalPinsVisible}
            title={
              pinVisibilityPrefs.globalVisible
                ? `マイピンを一括で一時非表示（現在 ${visibleUserPins.length}/${userPins.length} 件表示中）`
                : `マイピンの一括非表示を解除（全 ${userPins.length} 件）`
            }
            aria-label={
              pinVisibilityPrefs.globalVisible
                ? 'マイピンを一括非表示'
                : 'マイピンを表示再開'
            }
          >
            {pinVisibilityPrefs.globalVisible ? (
              <MapPin size={19} />
            ) : (
              <MapPinOff size={19} />
            )}
          </button>
        )}

        <div className="locate-control-row">
          {locateToast && (
            <div
              className={`locate-toast ${locateToast.tone === 'error' ? 'is-error' : ''}`}
              role="status"
            >
              {locateToast.text}
            </div>
          )}
          <button
            type="button"
            className={`locate-me-btn ${isLocating ? 'is-loading' : ''}`}
            onClick={handleLocateMe}
            disabled={isLocating}
            title="現在地へ移動"
            aria-label="現在地へ移動"
          >
            {isLocating ? (
              <Loader2 size={20} className="spin-icon" />
            ) : (
              <LocateFixed size={20} />
            )}
          </button>
        </div>
      </div>

      <div className="camera-hint-pill">
        {isPinPlacementMode
          ? '【マイピン配置モード】地図上の登録したい地点をクリックしてください'
          : 'マップをクリックで海抜標高・ピン登録 ・ 避難所クリックで地上視点移動 ・ 右ドラッグで3D回転'}
      </div>

      <ReferenceModal
        open={showReferences}
        onClose={() => setShowReferences(false)}
      />
    </div>
  );
}
export default App;
