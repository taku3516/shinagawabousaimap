import type * as Cesium from 'cesium';
import type { DisasterLayer, LayerRuntimeState } from './types';

type Listener = (states: LayerRuntimeState[]) => void;

const LAYER_PREFS_STORAGE_KEY = 'shinagawa-bousai-layer-prefs-v1';

export interface SavedLayerPrefs {
  enabled: Record<string, boolean>;
  params: Record<string, Record<string, unknown>>;
}

type PrefsChangeListener = (prefs: SavedLayerPrefs) => void;

function loadSavedLayerPrefs(): SavedLayerPrefs | null {
  try {
    const raw = window.localStorage.getItem(LAYER_PREFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLayerPrefs>;
    return {
      enabled: parsed.enabled ?? {},
      params: parsed.params ?? {},
    };
  } catch {
    return null;
  }
}

function saveLayerPrefs(states: Map<string, LayerRuntimeState>): void {
  try {
    const enabled: Record<string, boolean> = {};
    const params: Record<string, Record<string, unknown>> = {};
    for (const [id, st] of states.entries()) {
      enabled[id] = st.enabled;
      params[id] = st.params;
    }
    window.localStorage.setItem(
      LAYER_PREFS_STORAGE_KEY,
      JSON.stringify({ enabled, params })
    );
  } catch {
    // localStorage利用不可時は無視
  }
}

/**
 * 災害レイヤーのライフサイクルを一元管理するマネージャクラス
 *
 * - UI層（React）と3D描画層（Cesium）を疎結合に保つ仲介役
 * - 遅延初期化（Lazy Init）と無効化時の確実なクリーンアップ（destroy）を保証
 * - 個別レイヤーのエラーを分離し、アプリ全体への波及を防止
 * - レイヤーの表示状態とパラメータを localStorage に自動保存・復元
 * - 外部（Firestore クラウド同期）からの設定適用・変更購読にも対応
 */
export class LayerManager {
  private viewer: Cesium.Viewer | null = null;
  private states = new Map<string, LayerRuntimeState>();
  private listeners = new Set<Listener>();
  private prefsListeners = new Set<PrefsChangeListener>();
  private snapshot: LayerRuntimeState[] = [];
  private savedPrefs: SavedLayerPrefs | null = loadSavedLayerPrefs();
  private suppressPrefsNotify = false;

  /**
   * 単一レイヤーを登録
   */
  register(layer: DisasterLayer): void {
    if (this.states.has(layer.id)) {
      console.warn(
        `[LayerManager] レイヤーID "${layer.id}" は既に登録されています。上書きします。`
      );
      this.unregister(layer.id);
    }

    const defaultParams: Record<string, unknown> = {};
    for (const ctrl of layer.controls ?? []) {
      defaultParams[ctrl.key] = ctrl.defaultValue;
    }

    const savedEnabled = this.savedPrefs?.enabled[layer.id];
    const savedParams = this.savedPrefs?.params[layer.id];

    this.states.set(layer.id, {
      id: layer.id,
      layer,
      enabled:
        typeof savedEnabled === 'boolean'
          ? savedEnabled
          : Boolean(layer.enabledDefault),
      status: 'idle',
      params: savedParams ? { ...defaultParams, ...savedParams } : defaultParams,
    });

    this.emit();
  }

  /**
   * 複数レイヤーを一括登録
   */
  registerAll(layers: DisasterLayer[]): void {
    for (const layer of layers) {
      this.register(layer);
    }
  }

  /**
   * レイヤーを動的に登録解除（クリーンアップ込み）
   */
  unregister(id: string): void {
    const state = this.states.get(id);
    if (!state) return;

    if (this.viewer && !this.viewer.isDestroyed() && state.status === 'active') {
      try {
        state.layer.destroy(this.viewer);
      } catch (err) {
        console.error(`[LayerManager] destroy失敗 (${id}):`, err);
      }
    }
    this.states.delete(id);
    this.emit();
  }

  /**
   * Cesium.Viewer をアタッチし、enabled=true のレイヤーを並列初期化
   */
  async attachViewer(viewer: Cesium.Viewer): Promise<void> {
    this.viewer = viewer;
    const initialLayers = Array.from(this.states.values()).filter(
      (s) => s.enabled
    );
    await Promise.all(initialLayers.map((s) => this.activateLayer(s.id)));
  }

  /**
   * レイヤーのON/OFFを切り替え
   */
  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const state = this.states.get(id);
    if (!state) return;

    if (enabled) {
      await this.activateLayer(id);
    } else {
      this.deactivateLayer(id);
    }
    saveLayerPrefs(this.states);
    this.notifyPrefsChange();
  }

  /**
   * 複数レイヤーのON/OFFを一括切り替え
   */
  async setManyEnabled(ids: string[], enabled: boolean): Promise<void> {
    if (ids.length === 0) return;

    if (enabled) {
      const targets = ids.filter((id) => {
        const st = this.states.get(id);
        return st && !st.enabled;
      });
      await Promise.all(targets.map((id) => this.activateLayer(id)));
    } else {
      for (const id of ids) {
        const st = this.states.get(id);
        if (
          st &&
          (st.enabled || st.status === 'active' || st.status === 'loading')
        ) {
          this.deactivateLayer(id);
        }
      }
    }
    saveLayerPrefs(this.states);
    this.notifyPrefsChange();
  }

  /**
   * レイヤーのコントロールパラメータを更新
   */
  updateParam(id: string, key: string, value: unknown): void {
    const state = this.states.get(id);
    if (!state) return;

    const nextParams = { ...state.params, [key]: value };
    this.states.set(id, { ...state, params: nextParams });
    saveLayerPrefs(this.states);
    this.notifyPrefsChange();

    if (
      this.viewer &&
      !this.viewer.isDestroyed() &&
      state.enabled &&
      state.status === 'active'
    ) {
      try {
        state.layer.update(this.viewer, nextParams);
        this.viewer.scene.requestRender();
      } catch (err) {
        console.error(`[LayerManager] update失敗 (${id}):`, err);
        this.states.set(id, {
          ...this.states.get(id)!,
          status: 'error',
          errorMessage:
            err instanceof Error ? err.message : '更新中にエラーが発生しました',
        });
      }
    }

    this.emit();
  }

  /**
   * すべてのレイヤーを初期状態（enabledDefault & defaultValue）へリセット
   */
  async resetAll(): Promise<void> {
    try {
      window.localStorage.removeItem(LAYER_PREFS_STORAGE_KEY);
    } catch {
      // ignore
    }
    this.savedPrefs = null;
    for (const state of this.states.values()) {
      const defaultParams: Record<string, unknown> = {};
      for (const ctrl of state.layer.controls ?? []) {
        defaultParams[ctrl.key] = ctrl.defaultValue;
      }
      this.states.set(state.id, { ...state, params: defaultParams });

      const shouldEnable = Boolean(state.layer.enabledDefault);
      if (shouldEnable) {
        if (
          state.status === 'active' &&
          this.viewer &&
          !this.viewer.isDestroyed()
        ) {
          state.layer.update(this.viewer, defaultParams);
        } else {
          await this.activateLayer(state.id);
        }
      } else if (state.enabled || state.status === 'active') {
        this.deactivateLayer(state.id);
      }
    }
    this.emit();
    this.notifyPrefsChange();
  }

  /**
   * 現在のレイヤー設定スナップショットを取得（クラウド同期用）
   */
  getPrefsSnapshot(): SavedLayerPrefs {
    const enabled: Record<string, boolean> = {};
    const params: Record<string, Record<string, unknown>> = {};
    for (const [id, st] of this.states.entries()) {
      enabled[id] = st.enabled;
      params[id] = { ...st.params };
    }
    return { enabled, params };
  }

  /**
   * クラウドから受信したレイヤー設定を一括適用（再書き込みループを抑制）
   */
  async applyExternalPrefs(prefs: SavedLayerPrefs): Promise<void> {
    this.suppressPrefsNotify = true;
    try {
      const toActivate: string[] = [];
      for (const state of this.states.values()) {
        const incomingParams = prefs.params?.[state.id];
        if (incomingParams && typeof incomingParams === 'object') {
          const defaultParams: Record<string, unknown> = {};
          for (const ctrl of state.layer.controls ?? []) {
            defaultParams[ctrl.key] = ctrl.defaultValue;
          }
          const mergedParams = { ...defaultParams, ...incomingParams };
          this.states.set(state.id, { ...state, params: mergedParams });
        }

        const latest = this.states.get(state.id)!;
        const incomingEnabled = prefs.enabled?.[state.id];
        if (typeof incomingEnabled === 'boolean') {
          if (incomingEnabled) {
            if (latest.status === 'active') {
              if (this.viewer && !this.viewer.isDestroyed()) {
                latest.layer.update(this.viewer, latest.params);
                this.viewer.scene.requestRender();
              }
            } else {
              toActivate.push(state.id);
            }
          } else if (
            latest.enabled ||
            latest.status === 'active' ||
            latest.status === 'loading'
          ) {
            this.deactivateLayer(state.id);
          }
        } else if (
          latest.enabled &&
          latest.status === 'active' &&
          this.viewer &&
          !this.viewer.isDestroyed()
        ) {
          latest.layer.update(this.viewer, latest.params);
          this.viewer.scene.requestRender();
        }
      }

      if (toActivate.length > 0) {
        await Promise.all(toActivate.map((id) => this.activateLayer(id)));
      }
      saveLayerPrefs(this.states);
      this.emit();
    } finally {
      this.suppressPrefsNotify = false;
    }
  }

  subscribePrefsChange(listener: PrefsChangeListener): () => void {
    this.prefsListeners.add(listener);
    return () => {
      this.prefsListeners.delete(listener);
    };
  }

  /**
   * 災害シナリオプリセットを一括適用（ローカル保存＆クラウド同期通知付き）
   */
  async applyScenarioPreset(
    enabledLayerIds: string[],
    paramOverrides?: Record<string, Record<string, unknown>>
  ): Promise<void> {
    const enabledSet = new Set(enabledLayerIds);
    const enabled: Record<string, boolean> = {};
    const params: Record<string, Record<string, unknown>> = {};

    for (const [id, st] of this.states.entries()) {
      enabled[id] = enabledSet.has(id);
      params[id] = paramOverrides?.[id]
        ? { ...st.params, ...paramOverrides[id] }
        : { ...st.params };
    }

    await this.applyExternalPrefs({ enabled, params });
    this.notifyPrefsChange();
  }

  /**
   * 全レイヤーのクリーンアップ（アンマウント時）
   */
  destroyAll(): void {
    if (this.viewer && !this.viewer.isDestroyed()) {
      for (const state of this.states.values()) {
        if (state.status === 'active' || state.status === 'loading') {
          try {
            state.layer.destroy(this.viewer);
          } catch (err) {
            console.error(`[LayerManager] destroyAll失敗 (${state.id}):`, err);
          }
        }
      }
    }
    this.viewer = null;
    for (const state of this.states.values()) {
      this.states.set(state.id, {
        ...state,
        status: 'idle',
        errorMessage: undefined,
      });
    }
    this.emit();
  }

  getStates(): LayerRuntimeState[] {
    return this.snapshot;
  }

  getLayerById(id: string): DisasterLayer | undefined {
    return this.states.get(id)?.layer;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async activateLayer(id: string): Promise<void> {
    const state = this.states.get(id);
    if (!state || !this.viewer || this.viewer.isDestroyed()) return;

    // 既にロード中またはアクティブならスキップ
    if (state.status === 'loading' || state.status === 'active') return;

    this.states.set(id, {
      ...state,
      enabled: true,
      status: 'loading',
      errorMessage: undefined,
    });
    this.emit();

    try {
      await state.layer.init(this.viewer);

      // init 完了前にユーザーが無効化していた場合は即座に破棄
      const latest = this.states.get(id);
      if (!latest || !latest.enabled || !this.viewer || this.viewer.isDestroyed()) {
        if (this.viewer && !this.viewer.isDestroyed()) {
          state.layer.destroy(this.viewer);
        }
        return;
      }

      state.layer.update(this.viewer, latest.params);
      this.states.set(id, {
        ...latest,
        status: 'active',
        errorMessage: undefined,
      });
      this.viewer.scene.requestRender();
    } catch (err) {
      console.error(`[LayerManager] init失敗 (${id}):`, err);
      const latest = this.states.get(id);
      if (latest) {
        this.states.set(id, {
          ...latest,
          enabled: false,
          status: 'error',
          errorMessage:
            err instanceof Error
              ? err.message
              : 'データの読み込みに失敗しました',
        });
      }
    }

    this.emit();
  }

  private deactivateLayer(id: string): void {
    const state = this.states.get(id);
    if (!state) return;

    if (this.viewer && !this.viewer.isDestroyed()) {
      try {
        state.layer.destroy(this.viewer);
        this.viewer.scene.requestRender();
      } catch (err) {
        console.error(`[LayerManager] destroy失敗 (${id}):`, err);
      }
    }

    this.states.set(id, {
      ...state,
      enabled: false,
      status: 'idle',
      errorMessage: undefined,
    });
    this.emit();
  }

  private emit(): void {
    this.snapshot = Array.from(this.states.values());
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  private notifyPrefsChange(): void {
    if (this.suppressPrefsNotify) return;
    const snap = this.getPrefsSnapshot();
    for (const listener of this.prefsListeners) {
      listener(snap);
    }
  }
}
