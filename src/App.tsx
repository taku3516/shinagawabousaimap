import * as Cesium from 'cesium';
import type { User } from 'firebase/auth';
import { Loader2, LocateFixed, MapPin, MapPinOff, Ruler } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChokaiDrillModal } from './components/ChokaiDrillModal';
import { DistrictDashboardModal } from './components/DistrictDashboardModal';
import { MapCanvas, type MapClickLocation } from './components/MapCanvas';
import {
  PreparednessModal,
  type PreparednessModalTab,
} from './components/PreparednessModal';
import { ReferenceModal } from './components/ReferenceModal';
import type { SubsidyMatchContext } from './components/SubsidyMatcherPanel';
import type {
  ChochomokuRecord,
  ChokaiRecord,
} from './components/Sidebar/ChokaiDirectoryPanel';
import { LayerPanel } from './components/Sidebar/LayerPanel';
import type { PendingPinCoords } from './components/Sidebar/MyPinsPanel';
import { ElevationPopup } from './components/Toolbar/ElevationPopup';
import { FeatureInspector } from './components/Toolbar/FeatureInspector';
import { HazardDiagnosisCard } from './components/Toolbar/HazardDiagnosisCard';
import { MeasurePanel } from './components/Toolbar/MeasurePanel';
import { MiniLegend } from './components/Toolbar/MiniLegend';
import {
  BASE_MAP_OPTIONS,
  CAMERA_PRESETS,
  type ScenarioPreset,
} from './config/appConfig';
import { LayerManager } from './core/LayerManager';
import {
  CurrentLocationRenderer,
  isWithinShinagawaRoughBounds,
} from './core/currentLocationMarker';
import { fetchElevationAt } from './core/elevationService';
import {
  diagnoseHazardAt,
  type HazardDiagnosisReport,
  type NearestShelter,
} from './core/hazardDiagnosisService';
import { MeasureRenderer, type MeasurePoint } from './core/measureRenderer';
import { buildShareUrl, parseShareUrlParams } from './core/shareUrl';
import { ShelterGuideRenderer } from './core/shelterGuideRenderer';
import {
  VerticalEvacRenderer,
  type VerticalEvacVisualState,
} from './core/verticalEvacRenderer';
import {
  isFirebaseConfigured,
  loadCloudSyncState,
  mergeLocalAndCloudPins,
  saveCloudSyncState,
  signInWithGoogle,
  signOutFromFirebase,
  subscribeAuthState,
  subscribeCloudSyncState,
  type SyncStatus,
} from './core/firebaseSync';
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
import { ChochomokuBorderLayer } from './layers/base/ChochomokuBorderLayer';
import { ChokaiBorderLayer } from './layers/base/ChokaiBorderLayer';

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
  const shelterGuideRef = useRef<ShelterGuideRenderer>(
    new ShelterGuideRenderer()
  );
  const measureRendererRef = useRef<MeasureRenderer>(new MeasureRenderer());
  const verticalEvacRendererRef = useRef<VerticalEvacRenderer>(
    new VerticalEvacRenderer()
  );
  const elevationAbortRef = useRef<AbortController | null>(null);
  const diagnosisAbortRef = useRef<AbortController | null>(null);
  const locateToastTimerRef = useRef<number | null>(null);
  const sharedViewAppliedRef = useRef(false);

  const [layerStates, setLayerStates] = useState<LayerRuntimeState[]>(() =>
    layerManager.getStates()
  );
  const [activePresetId, setActivePresetId] = useState(CAMERA_PRESETS[0].id);
  const [activeBaseMapId, setActiveBaseMapId] = useState(BASE_MAP_OPTIONS[0].id);
  const [pickedFeature, setPickedFeature] = useState<PickedFeatureInfo | null>(
    null
  );
  const [selectedChokaiName, setSelectedChokaiName] = useState<string | null>(
    null
  );
  const [selectedTownName, setSelectedTownName] = useState<string | null>(null);
  const [clickedElevation, setClickedElevation] =
    useState<ClickedElevationInfo | null>(null);
  const [isGroundViewActive, setIsGroundViewActive] = useState(false);
  const [showReferences, setShowReferences] = useState(false);
  const [showPreparedness, setShowPreparedness] = useState(false);
  const [preparednessTab, setPreparednessTab] =
    useState<PreparednessModalTab>('stockpile');
  const [subsidyContext, setSubsidyContext] = useState<
    SubsidyMatchContext | undefined
  >(undefined);
  const [drillChokai, setDrillChokai] = useState<ChokaiRecord | null>(null);
  const [showDistrictDashboard, setShowDistrictDashboard] = useState(false);

  // 総合防災カルテ＋最寄り避難所3Dガイドライン状態
  const [diagnosisLoading, setDiagnosisLoading] = useState(false);
  const [diagnosisReport, setDiagnosisReport] =
    useState<HazardDiagnosisReport | null>(null);
  const [shelterGuideVisible, setShelterGuideVisible] = useState(false);

  // 2点間の距離・標高差計測状態
  const [isMeasureMode, setIsMeasureMode] = useState(false);
  const [measurePointA, setMeasurePointA] = useState<MeasurePoint | null>(null);
  const [measurePointB, setMeasurePointB] = useState<MeasurePoint | null>(null);
  const isMeasureModeRef = useRef(isMeasureMode);
  isMeasureModeRef.current = isMeasureMode;
  const measurePointARef = useRef(measurePointA);
  measurePointARef.current = measurePointA;
  const measurePointBRef = useRef(measurePointB);
  measurePointBRef.current = measurePointB;

  // 現在地ボタン状態
  const [isLocating, setIsLocating] = useState(false);
  const [locateToast, setLocateToast] = useState<LocateToast | null>(null);
  const [lastCurrentLocation, setLastCurrentLocation] = useState<{
    longitude: number;
    latitude: number;
  } | null>(null);

  // Firebase Google認証・クラウド同期状態
  const firebaseEnabled = useMemo(() => isFirebaseConfigured(), []);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(firebaseEnabled);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);

  const cloudReadyUidRef = useRef<string | null>(null);
  const suppressCloudSaveRef = useRef(false);
  const cloudSaveTimerRef = useRef<number | null>(null);

  // マイピン状態
  const [userPins, setUserPins] = useState<UserPin[]>(() => loadUserPins());
  const [pinVisibilityPrefs, setPinVisibilityPrefs] =
    useState<PinVisibilityPrefs>(() => loadPinVisibilityPrefs());
  const [isPinPlacementMode, setIsPinPlacementMode] = useState(false);
  const [pendingPinCoords, setPendingPinCoords] =
    useState<PendingPinCoords | null>(null);

  const isPinPlacementModeRef = useRef(isPinPlacementMode);
  isPinPlacementModeRef.current = isPinPlacementMode;

  const userPinsRef = useRef(userPins);
  userPinsRef.current = userPins;

  const pinVisibilityPrefsRef = useRef(pinVisibilityPrefs);
  pinVisibilityPrefsRef.current = pinVisibilityPrefs;

  const visibleUserPins = useMemo(
    () =>
      userPins.filter((p) => isPinEffectivelyVisible(p, pinVisibilityPrefs)),
    [userPins, pinVisibilityPrefs]
  );

  const visibleUserPinsRef = useRef(visibleUserPins);
  visibleUserPinsRef.current = visibleUserPins;

  const scheduleCloudSave = useCallback(() => {
    const uid = cloudReadyUidRef.current;
    if (!uid || suppressCloudSaveRef.current) return;

    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }
    setSyncStatus('syncing');
    cloudSaveTimerRef.current = window.setTimeout(() => {
      cloudSaveTimerRef.current = null;
      const activeUid = cloudReadyUidRef.current;
      if (!activeUid) return;
      void saveCloudSyncState(activeUid, {
        pins: userPinsRef.current,
        pinVisibility: pinVisibilityPrefsRef.current,
        layers: layerManager.getPrefsSnapshot(),
      })
        .then(() => {
          setSyncStatus('synced');
          setSyncError(null);
        })
        .catch((err: unknown) => {
          console.error('[FirebaseSync] クラウド保存エラー:', err);
          setSyncStatus('error');
          setSyncError(
            'クラウド保存に失敗しました（Firestoreルールの公開状態を確認してください）'
          );
        });
    }, 350);
  }, [layerManager]);

  useEffect(() => {
    return layerManager.subscribe(setLayerStates);
  }, [layerManager]);

  // レイヤーON/OFF・パラメータ変更時にクラウド同期をスケジュール
  useEffect(() => {
    return layerManager.subscribePrefsChange(() => {
      scheduleCloudSave();
    });
  }, [layerManager, scheduleCloudSave]);

  // Firebase Auth 認証状態の監視
  useEffect(() => {
    if (!firebaseEnabled) {
      setAuthLoading(false);
      return;
    }
    const unsub = subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthLoading(false);
    });
    return unsub;
  }, [firebaseEnabled]);

  // ログイン後の初回同期＆リアルタイム受信
  useEffect(() => {
    if (!authUser) {
      cloudReadyUidRef.current = null;
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      setSyncStatus('idle');
      setSyncError(null);
      return;
    }

    let cancelled = false;
    let unsubscribeRemote: (() => void) | null = null;
    const uid = authUser.uid;

    const initCloudSync = async () => {
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const remote = await loadCloudSyncState(uid);
        if (cancelled) return;

        if (remote) {
          const { merged, hadLocalOnly } = mergeLocalAndCloudPins(
            userPinsRef.current,
            remote.pins
          );

          suppressCloudSaveRef.current = true;
          try {
            setUserPins(merged);
            setPinVisibilityPrefs(remote.pinVisibility);
            await layerManager.applyExternalPrefs(remote.layers);
          } finally {
            suppressCloudSaveRef.current = false;
          }

          if (hadLocalOnly) {
            await saveCloudSyncState(uid, {
              pins: merged,
              pinVisibility: remote.pinVisibility,
              layers: layerManager.getPrefsSnapshot(),
            });
          }
        } else {
          // 初回ログイン時はローカルの現在設定をクラウドへ保存
          await saveCloudSyncState(uid, {
            pins: userPinsRef.current,
            pinVisibility: pinVisibilityPrefsRef.current,
            layers: layerManager.getPrefsSnapshot(),
          });
        }

        if (cancelled) return;
        cloudReadyUidRef.current = uid;
        setSyncStatus('synced');

        unsubscribeRemote = subscribeCloudSyncState(
          uid,
          (incoming) => {
            if (cancelled) return;
            suppressCloudSaveRef.current = true;
            setUserPins(incoming.pins);
            setPinVisibilityPrefs(incoming.pinVisibility);
            void layerManager
              .applyExternalPrefs(incoming.layers)
              .finally(() => {
                suppressCloudSaveRef.current = false;
                setSyncStatus('synced');
              });
          },
          (err) => {
            console.error('[FirebaseSync] リアルタイム監視エラー:', err);
            setSyncStatus('error');
            setSyncError('リアルタイム同期でエラーが発生しました');
          }
        );
      } catch (err) {
        if (cancelled) return;
        console.error('[FirebaseSync] 初回同期エラー:', err);
        setSyncStatus('error');
        setSyncError(
          'Firestoreへの接続に失敗しました（データベース作成・ルール公開を確認してください）'
        );
      }
    };

    void initCloudSync();

    return () => {
      cancelled = true;
      cloudReadyUidRef.current = null;
      if (unsubscribeRemote) unsubscribeRemote();
    };
  }, [authUser, layerManager]);

  const handleSignIn = useCallback(() => {
    setSyncError(null);
    void signInWithGoogle().catch((err: unknown) => {
      console.error('[FirebaseAuth] ログインエラー:', err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        setSyncError(
          'このドメインがFirebaseの承認済みドメインに登録されていません'
        );
      } else {
        setSyncError('Googleログインに失敗しました');
      }
    });
  }, []);

  const handleSignOut = useCallback(() => {
    void signOutFromFirebase().catch((err: unknown) => {
      console.error('[FirebaseAuth] ログアウトエラー:', err);
    });
  }, []);

  // ピン配列・表示設定変更時に localStorage 保存＆Cesium 3D表示同期＆クラウド同期
  useEffect(() => {
    saveUserPins(userPins);
    savePinVisibilityPrefs(pinVisibilityPrefs);
    if (viewerRef.current && !viewerRef.current.isDestroyed()) {
      pinRendererRef.current.sync(viewerRef.current, visibleUserPins);
    }
    scheduleCloudSave();
  }, [userPins, pinVisibilityPrefs, visibleUserPins, scheduleCloudSave]);

  useEffect(() => {
    return () => {
      elevationAbortRef.current?.abort();
      diagnosisAbortRef.current?.abort();
      if (locateToastTimerRef.current !== null) {
        window.clearTimeout(locateToastTimerRef.current);
      }
      locationRendererRef.current.clear(viewerRef.current);
      shelterGuideRef.current.clear(viewerRef.current);
      measureRendererRef.current.clear(viewerRef.current);
      verticalEvacRendererRef.current.clear(viewerRef.current);
    };
  }, []);

  // 計測点の変更を Cesium 3D マーカー＆ラインへ同期
  useEffect(() => {
    if (viewerRef.current && !viewerRef.current.isDestroyed()) {
      measureRendererRef.current.sync(
        viewerRef.current,
        measurePointA,
        measurePointB
      );
    }
  }, [measurePointA, measurePointB]);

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
        setLastCurrentLocation({ longitude, latitude });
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

  const handleViewerReady = useCallback(
    (viewer: Cesium.Viewer) => {
      viewerRef.current = viewer;
      pinRendererRef.current.sync(viewer, visibleUserPinsRef.current);

      // URL共有パラメータがあれば視点と表示レイヤーを自動復元
      if (!sharedViewAppliedRef.current) {
        sharedViewAppliedRef.current = true;
        const shared = parseShareUrlParams();
        if (shared) {
          if (shared.layers && shared.layers.length > 0) {
            void layerManager.applyScenarioPreset(shared.layers);
          }
          viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(
              shared.lon,
              shared.lat,
              shared.height
            ),
            orientation: {
              heading: Cesium.Math.toRadians(shared.headingDeg),
              pitch: Cesium.Math.toRadians(shared.pitchDeg),
              roll: 0,
            },
            duration: 1.2,
          });
        }
      }
    },
    [layerManager]
  );

  const handleApplyScenarioPreset = useCallback(
    (preset: ScenarioPreset) => {
      void layerManager.applyScenarioPreset(
        preset.enabledLayerIds,
        preset.paramOverrides
      );
      showLocateToast({
        text: `「${preset.label}」おすすめ表示に切り替えました`,
        tone: 'info',
      });
    },
    [layerManager, showLocateToast]
  );

  const handleShareView = useCallback(() => {
    const enabledIds = layerStates
      .filter((s) => s.enabled)
      .map((s) => s.id);
    const shareUrl = buildShareUrl(viewerRef.current, enabledIds);

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (isMobile && typeof navigator.share === 'function') {
      void navigator
        .share({
          title: '品川区 3D防災マップ',
          text: '品川区3D防災マップの現在の視点を共有します',
          url: shareUrl,
        })
        .catch(() => {});
      return;
    }

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(shareUrl)
        .then(() => {
          showLocateToast({
            text: '現在の視点とレイヤーの共有リンクをコピーしました',
            tone: 'info',
          });
        })
        .catch(() => {
          showLocateToast({
            text: 'クリップボードへのコピーに失敗しました',
            tone: 'error',
          });
        });
    } else {
      window.prompt('共有リンクをコピーしてください:', shareUrl);
    }
  }, [layerStates, showLocateToast]);

  const handleToggleMeasureMode = useCallback(() => {
    setIsMeasureMode((prev) => {
      const next = !prev;
      if (next) {
        setIsPinPlacementMode(false);
        setClickedElevation(null);
      } else {
        setMeasurePointA(null);
        setMeasurePointB(null);
      }
      return next;
    });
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
    // 2点間の距離・標高差計測モード中
    if (isMeasureModeRef.current && loc) {
      const pt: MeasurePoint = {
        longitude: loc.longitude,
        latitude: loc.latitude,
        elevationMeters: null,
        loadingElevation: true,
      };
      if (!measurePointARef.current || measurePointBRef.current) {
        setMeasurePointA(pt);
        setMeasurePointB(null);
        void fetchElevationAt(loc.longitude, loc.latitude)
          .then((res) => {
            setMeasurePointA((curr) =>
              curr &&
              curr.longitude === loc.longitude &&
              curr.latitude === loc.latitude
                ? {
                    ...curr,
                    elevationMeters: res.elevationMeters,
                    loadingElevation: false,
                  }
                : curr
            );
          })
          .catch(() => {
            setMeasurePointA((curr) =>
              curr ? { ...curr, loadingElevation: false } : curr
            );
          });
      } else {
        setMeasurePointB(pt);
        void fetchElevationAt(loc.longitude, loc.latitude)
          .then((res) => {
            setMeasurePointB((curr) =>
              curr &&
              curr.longitude === loc.longitude &&
              curr.latitude === loc.latitude
                ? {
                    ...curr,
                    elevationMeters: res.elevationMeters,
                    loadingElevation: false,
                  }
                : curr
            );
          })
          .catch(() => {
            setMeasurePointB((curr) =>
              curr ? { ...curr, loadingElevation: false } : curr
            );
          });
      }
      setClickedElevation(null);
      return;
    }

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

  const handleSelectAddressLocation = useCallback((coords: PendingPinCoords) => {
    setIsPinPlacementMode(false);
    setClickedElevation(null);
    setPendingPinCoords(coords);
    setIsGroundViewActive(false);
    if (viewerRef.current && !viewerRef.current.isDestroyed()) {
      viewerRef.current.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(
          coords.longitude,
          coords.latitude - 0.004,
          580
        ),
        orientation: {
          heading: Cesium.Math.toRadians(0),
          pitch: Cesium.Math.toRadians(-45),
          roll: 0,
        },
        duration: 1.1,
      });
    }
  }, []);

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

  const handleImportPins = useCallback((incoming: UserPin[]): number => {
    const existingIds = new Set(userPinsRef.current.map((p) => p.id));
    const uniqueNew = incoming.filter((p) => !existingIds.has(p.id));
    if (uniqueNew.length > 0) {
      setUserPins((prev) => [...uniqueNew, ...prev]);
    }
    return uniqueNew.length;
  }, []);

  const runHazardDiagnosis = useCallback(
    (longitude: number, latitude: number, label: string) => {
      diagnosisAbortRef.current?.abort();
      const controller = new AbortController();
      diagnosisAbortRef.current = controller;

      setClickedElevation(null);
      setPickedFeature(null);
      setDiagnosisLoading(true);
      setDiagnosisReport(null);

      void diagnoseHazardAt(longitude, latitude, label, controller.signal)
        .then((report) => {
          if (controller.signal.aborted) return;
          setDiagnosisReport(report);
          setDiagnosisLoading(false);
          setShelterGuideVisible(true);
          if (viewerRef.current && !viewerRef.current.isDestroyed()) {
            shelterGuideRef.current.show(
              viewerRef.current,
              report.longitude,
              report.latitude,
              report.nearestShelters
            );
          }
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          console.error('[HazardDiagnosis] 診断エラー:', err);
          setDiagnosisLoading(false);
        });
    },
    []
  );

  const handleDiagnosePin = useCallback(
    (pin: UserPin) => {
      runHazardDiagnosis(pin.longitude, pin.latitude, pin.name);
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            pin.longitude,
            pin.latitude - 0.005,
            780
          ),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-45),
            roll: 0,
          },
          duration: 1.1,
        });
      }
    },
    [runHazardDiagnosis]
  );

  const handleToggleShelterGuide = useCallback(() => {
    setShelterGuideVisible((prev) => {
      const next = !prev;
      const viewer = viewerRef.current;
      if (viewer && !viewer.isDestroyed()) {
        if (next && diagnosisReport) {
          shelterGuideRef.current.show(
            viewer,
            diagnosisReport.longitude,
            diagnosisReport.latitude,
            diagnosisReport.nearestShelters
          );
        } else {
          shelterGuideRef.current.clear(viewer);
        }
      }
      return next;
    });
  }, [diagnosisReport]);

  const handleCloseDiagnosis = useCallback(() => {
    diagnosisAbortRef.current?.abort();
    setDiagnosisLoading(false);
    setDiagnosisReport(null);
    setShelterGuideVisible(false);
    shelterGuideRef.current.clear(viewerRef.current);
  }, []);

  const updateChokaiHighlight = useCallback(
    (name: string | null) => {
      setSelectedChokaiName(name);
      const layer = layerManager.getLayerById('shinagawa-chokai-border');
      if (layer instanceof ChokaiBorderLayer) {
        layer.setHighlight(viewerRef.current, name);
      }
    },
    [layerManager]
  );

  const updateTownHighlight = useCallback(
    (name: string | null) => {
      setSelectedTownName(name);
      const layer = layerManager.getLayerById('shinagawa-chochomoku-border');
      if (layer instanceof ChochomokuBorderLayer) {
        layer.setHighlight(viewerRef.current, name);
      }
    },
    [layerManager]
  );

  const handleFeaturePick = useCallback(
    (feature: PickedFeatureInfo | null) => {
      setPickedFeature(feature);
      if (feature) {
        // 地物詳細パネル表示時は標高ポップアップを自動で閉じて視認性を確保
        setClickedElevation(null);
        const chokaiProp = feature.properties.find(
          (p) => p.key === '町会・自治会名'
        );
        const townProp = feature.properties.find((p) => p.key === '町丁目名');
        updateChokaiHighlight(chokaiProp ? chokaiProp.value : null);
        updateTownHighlight(townProp ? townProp.value : null);
      } else {
        updateChokaiHighlight(null);
        updateTownHighlight(null);
      }
    },
    [updateChokaiHighlight, updateTownHighlight]
  );

  const handleSelectChokai = useCallback(
    (record: ChokaiRecord) => {
      void layerManager
        .setEnabled('shinagawa-chokai-border', true)
        .then(() => {
          updateChokaiHighlight(record.name);
        });

      setClickedElevation(null);
      setIsGroundViewActive(false);
      setPickedFeature({
        title: record.name,
        subtitle: `${record.region}（町会・自治会区域）`,
        groundViewTarget: {
          longitude: record.longitude,
          latitude: record.latitude,
          label: record.name,
        },
        properties: [
          { key: '地域区分', value: record.region },
          { key: '対象区域', value: record.addressArea },
          { key: '地域危険度', value: record.regionalRisk },
          { key: '液状化リスク', value: record.liquefaction },
          { key: '想定震度（都心南部）', value: record.seismic },
          { key: '最寄り避難所', value: record.nearestShelter },
          ...(record.intro ? [{ key: '町会の紹介', value: record.intro }] : []),
          ...(record.officialUrl
            ? [{ key: '公式ページ', value: record.officialUrl }]
            : []),
        ],
      });

      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            record.longitude,
            record.latitude - 0.0042,
            620
          ),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-45),
            roll: 0,
          },
          duration: 1.1,
        });
      }
    },
    [layerManager, updateChokaiHighlight]
  );

  const handleDiagnoseChokai = useCallback(
    (record: ChokaiRecord) => {
      void layerManager
        .setEnabled('shinagawa-chokai-border', true)
        .then(() => {
          updateChokaiHighlight(record.name);
        });
      runHazardDiagnosis(record.longitude, record.latitude, record.name);
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            record.longitude,
            record.latitude - 0.005,
            780
          ),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-45),
            roll: 0,
          },
          duration: 1.1,
        });
      }
    },
    [layerManager, runHazardDiagnosis, updateChokaiHighlight]
  );

  const handleSelectTown = useCallback(
    (record: ChochomokuRecord) => {
      void layerManager
        .setEnabled('shinagawa-chochomoku-border', true)
        .then(() => {
          updateTownHighlight(record.name);
        });
      updateChokaiHighlight(null);
      setClickedElevation(null);
      setIsGroundViewActive(false);

      const density =
        record.areaHa > 0
          ? `${Math.round(record.population / record.areaHa).toLocaleString()}人/ha`
          : null;

      setPickedFeature({
        title: `品川区 ${record.name}`,
        subtitle: `${record.district}（町丁目・令和2年国勢調査）`,
        groundViewTarget: {
          longitude: record.longitude,
          latitude: record.latitude,
          label: record.name,
        },
        properties: [
          { key: '所属5大地区', value: record.district },
          { key: '人口', value: `${record.population.toLocaleString()}人` },
          { key: '世帯数', value: `${record.households.toLocaleString()}世帯` },
          {
            key: '面積',
            value: `${record.areaHa.toFixed(2)} ha${density ? `（密度 ${density}）` : ''}`,
          },
          { key: '地域危険度', value: record.regionalRisk },
        ],
      });

      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            record.longitude,
            record.latitude - 0.0045,
            680
          ),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-45),
            roll: 0,
          },
          duration: 1.1,
        });
      }
    },
    [layerManager, updateChokaiHighlight, updateTownHighlight]
  );

  const handleDiagnoseTown = useCallback(
    (record: ChochomokuRecord) => {
      void layerManager
        .setEnabled('shinagawa-chochomoku-border', true)
        .then(() => {
          updateTownHighlight(record.name);
        });
      runHazardDiagnosis(
        record.longitude,
        record.latitude,
        `品川区 ${record.name}`
      );
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            record.longitude,
            record.latitude - 0.005,
            780
          ),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-45),
            roll: 0,
          },
          duration: 1.1,
        });
      }
    },
    [layerManager, runHazardDiagnosis, updateTownHighlight]
  );

  const handleFocusShelter = useCallback((shelter: NearestShelter) => {
    setIsGroundViewActive(false);
    if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
    viewerRef.current.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        shelter.longitude,
        shelter.latitude - 0.004,
        560
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-42),
        roll: 0,
      },
      duration: 1.1,
    });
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

  const handleRenderVerticalEvac = useCallback((state: VerticalEvacVisualState) => {
    if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
    verticalEvacRendererRef.current.render(viewerRef.current, state);
  }, []);

  const handleAnimateVerticalEvac = useCallback(
    (
      state: VerticalEvacVisualState,
      onProgress: (depth: number) => void,
      onComplete: () => void
    ) => {
      if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
      verticalEvacRendererRef.current.animateWaterRise(
        viewerRef.current,
        state,
        onProgress,
        onComplete
      );
    },
    []
  );

  const handleClearVerticalEvac = useCallback(() => {
    verticalEvacRendererRef.current.clear(viewerRef.current);
  }, []);

  const handleOpenPreparednessWithTab = useCallback(
    (tab: PreparednessModalTab, ctx?: SubsidyMatchContext) => {
      setPreparednessTab(tab);
      if (ctx !== undefined) {
        setSubsidyContext(ctx);
      }
      setShowPreparedness(true);
    },
    []
  );

  const handleFocusCoords = useCallback((longitude: number, latitude: number) => {
    setIsGroundViewActive(false);
    if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
    viewerRef.current.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        longitude,
        latitude - 0.004,
        560
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-42),
        roll: 0,
      },
      duration: 1.1,
    });
  }, []);

  const handleStartWalkthroughPin = useCallback(
    (chokai: ChokaiRecord) => {
      setPendingPinCoords({
        longitude: chokai.longitude,
        latitude: chokai.latitude,
        suggestedAddress: `${chokai.name}（${chokai.addressArea || '品川区'}）まち歩き気づきメモ`,
      });
      handleFocusCoords(chokai.longitude, chokai.latitude);
    },
    [handleFocusCoords]
  );

  return (
    <div
      className={`app-shell ${
        isPinPlacementMode || isMeasureMode ? 'is-pin-mode' : ''
      }`}
    >
      <MapCanvas
        layerManager={layerManager}
        onViewerReady={handleViewerReady}
        onFeaturePick={handleFeaturePick}
        onMapClickLocation={handleMapClickLocation}
      />

      <LayerPanel
        states={layerStates}
        activePresetId={activePresetId}
        activeBaseMapId={activeBaseMapId}
        firebaseEnabled={firebaseEnabled}
        authUser={authUser}
        authLoading={authLoading}
        syncStatus={syncStatus}
        syncError={syncError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        pins={userPins}
        pinVisibilityPrefs={pinVisibilityPrefs}
        isPinPlacementMode={isPinPlacementMode}
        pendingPinCoords={pendingPinCoords}
        onSelectPreset={handleSelectPreset}
        onSelectBaseMap={handleSelectBaseMap}
        onApplyScenarioPreset={handleApplyScenarioPreset}
        onShareView={handleShareView}
        onOpenPreparedness={() => handleOpenPreparednessWithTab('stockpile')}
        onOpenDistrictDashboard={() => setShowDistrictDashboard(true)}
        onOpenReferences={() => setShowReferences(true)}
        onToggle={handleToggleLayer}
        onSetManyEnabled={handleSetManyLayersEnabled}
        onParamChange={handleParamChange}
        onResetAll={handleResetAll}
        onTogglePinPlacementMode={setIsPinPlacementMode}
        onSelectAddressLocation={handleSelectAddressLocation}
        onCancelPendingPin={() => setPendingPinCoords(null)}
        onSavePin={handleSavePin}
        onDeletePin={handleDeletePin}
        onTogglePinVisible={handleTogglePinVisible}
        onSetManyPinsVisible={handleSetManyPinsVisible}
        onToggleTagVisible={handleToggleTagVisible}
        onToggleGlobalPinsVisible={handleToggleGlobalPinsVisible}
        onImportPins={handleImportPins}
        onDiagnosePin={handleDiagnosePin}
        onFocusPin={handleFocusPin}
        onGroundViewPin={handleGroundViewPin}
        selectedChokaiName={selectedChokaiName}
        selectedTownName={selectedTownName}
        onSelectChokai={handleSelectChokai}
        onDiagnoseChokai={handleDiagnoseChokai}
        onOpenChokaiDrillSheet={(rec) => setDrillChokai(rec)}
        onSelectTown={handleSelectTown}
        onDiagnoseTown={handleDiagnoseTown}
      />

      <FeatureInspector
        feature={pickedFeature}
        isGroundViewActive={isGroundViewActive}
        onClose={() => {
          setPickedFeature(null);
          updateChokaiHighlight(null);
          updateTownHighlight(null);
          verticalEvacRendererRef.current.clear(viewerRef.current);
        }}
        onFlyToGroundView={handleFlyToGroundView}
        onExitGroundView={handleExitGroundView}
        onDiagnoseTarget={(lon, lat, label) =>
          runHazardDiagnosis(lon, lat, label)
        }
        onRenderVerticalEvac={handleRenderVerticalEvac}
        onAnimateVerticalEvac={handleAnimateVerticalEvac}
        onClearVerticalEvac={handleClearVerticalEvac}
        onOpenSubsidyDiagnosis={() => handleOpenPreparednessWithTab('supports')}
      />

      <HazardDiagnosisCard
        loading={diagnosisLoading}
        report={diagnosisReport}
        pins={userPins}
        guideVisible={shelterGuideVisible}
        onToggleGuide={handleToggleShelterGuide}
        onFocusShelter={handleFocusShelter}
        onGroundViewShelter={(s) =>
          handleFlyToGroundView(s.longitude, s.latitude)
        }
        onOpenSubsidyMatcher={(rep) =>
          handleOpenPreparednessWithTab('supports', {
            townName: rep.townName,
            elevationMeters: rep.elevationMeters,
            fireRank: rep.regionalRisk?.fireRank ?? null,
            totalRank: rep.regionalRisk?.totalRank ?? null,
            liquefactionRank: rep.liquefaction?.rank ?? null,
          })
        }
        onClose={handleCloseDiagnosis}
      />

      <MeasurePanel
        active={isMeasureMode}
        pointA={measurePointA}
        pointB={measurePointB}
        onReset={() => {
          setMeasurePointA(null);
          setMeasurePointB(null);
        }}
        onClose={() => {
          setIsMeasureMode(false);
          setMeasurePointA(null);
          setMeasurePointB(null);
        }}
      />

      <ElevationPopup
        info={clickedElevation}
        onClose={() => setClickedElevation(null)}
        onAddPinHere={handleAddPinFromElevation}
        onDiagnoseHere={(lon, lat) =>
          runHazardDiagnosis(lon, lat, '選択した地点')
        }
      />

      <MiniLegend states={layerStates} />

      <div className="map-floating-controls">
        <button
          type="button"
          className={`floating-circle-btn ${
            isMeasureMode ? 'is-measure-active' : ''
          }`}
          onClick={handleToggleMeasureMode}
          title={
            isMeasureMode
              ? '2点計測モードを終了'
              : '2点間の距離・標高差をチェック'
          }
          aria-label="2点間の距離・標高差をチェック"
        >
          <Ruler size={19} />
        </button>
        {lastCurrentLocation && (
          <button
            type="button"
            className="floating-circle-btn is-diagnose-float"
            onClick={() =>
              runHazardDiagnosis(
                lastCurrentLocation.longitude,
                lastCurrentLocation.latitude,
                '現在地'
              )
            }
            title="現在地の総合防災カルテを診断"
            aria-label="現在地の総合防災カルテを診断"
          >
            <MapPin size={19} style={{ display: 'none' }} />
            <span className="floating-diagnose-label">診断</span>
          </button>
        )}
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
      <PreparednessModal
        open={showPreparedness}
        initialTab={preparednessTab}
        subsidyContext={subsidyContext}
        onFocusLocation={handleFocusCoords}
        onClose={() => setShowPreparedness(false)}
      />
      <ChokaiDrillModal
        chokai={drillChokai}
        onClose={() => setDrillChokai(null)}
        onStartWalkthroughPin={handleStartWalkthroughPin}
      />
      <DistrictDashboardModal
        open={showDistrictDashboard}
        onClose={() => setShowDistrictDashboard(false)}
        onFocusTown={(row) => {
          void layerManager
            .setEnabled('shinagawa-chochomoku-border', true)
            .then(() => updateTownHighlight(row.name));
          handleFocusCoords(row.longitude, row.latitude);
        }}
        onDiagnoseTown={(row) => {
          void layerManager
            .setEnabled('shinagawa-chochomoku-border', true)
            .then(() => updateTownHighlight(row.name));
          runHazardDiagnosis(row.longitude, row.latitude, `品川区 ${row.name}`);
          handleFocusCoords(row.longitude, row.latitude);
        }}
      />
    </div>
  );
}
export default App;
