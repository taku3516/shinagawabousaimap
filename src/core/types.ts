import type * as Cesium from 'cesium';

/**
 * 災害レイヤーのカテゴリ定義
 * 新しいカテゴリを追加する場合はここに追加し、CATEGORY_META に表示情報を登録します。
 */
export type LayerCategory =
  | 'water'
  | 'earthquake'
  | 'landslide'
  | 'facility'
  | 'base';

export interface CategoryMeta {
  id: LayerCategory;
  label: string;
  shortLabel: string;
  accentColor: string;
  description: string;
}

/**
 * データ出所・信頼性区分
 * - verified: 自治体・国土地理院・PLATEAU等の公式実データ読込
 * - estimated: 公式資料・地形・公開調査等から作成した参考・推定値
 * - mock: 開発・デモ用の仮・ダミー値
 */
export type DataReliability = 'verified' | 'estimated' | 'mock';

/**
 * レイヤーごとのデータ出所・信頼性メタデータ（全レイヤー必須）
 */
export interface LayerProvenance {
  dataReliability: DataReliability;
  sourceTitle: string;
  sourceUrl?: string;
  dataNote?: string;
}

/**
 * レイヤーごとの動的UIコントロール定義
 * UIはこの配列から自動的にスライダー・セレクトボックス・トグルを生成します。
 */
export interface SliderControl {
  type: 'slider';
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface SelectControl {
  type: 'select';
  key: string;
  label: string;
  options: Array<{ label: string; value: string }>;
  defaultValue: string;
}

export interface ToggleControl {
  type: 'toggle';
  key: string;
  label: string;
  defaultValue: boolean;
}

export type LayerControl = SliderControl | SelectControl | ToggleControl;

/**
 * 凡例アイテム定義
 */
export interface LegendItem {
  label: string;
  color: string;
}

/**
 * すべての災害・都市レイヤーが実装する共通インターフェース（Layer Interface Pattern）
 * 新規レイヤーを追加する際は、このインターフェースを実装したクラス/オブジェクトを作成し、
 * `src/layers/index.ts` の登録配列に追加するだけでUIと3Dマップに自動統合されます。
 */
export interface DisasterLayer {
  /** 一意のレイヤーID */
  readonly id: string;
  /** UI表示名 */
  readonly name: string;
  /** カテゴリ分類 */
  readonly category: LayerCategory;
  /** レイヤーの概要説明 */
  readonly description?: string;
  /** データ出所・信頼性メタデータ（必須） */
  readonly provenance: LayerProvenance;
  /** 互換用出典テキスト（任意） */
  readonly attribution?: string;
  /** 初期表示フラグ */
  readonly enabledDefault?: boolean;
  /** スライダー・セレクト・トグル等のUI定義（UI自動生成用） */
  readonly controls?: LayerControl[];
  /** 凡例表示用データ */
  readonly legend?: LegendItem[];

  /** レイヤー有効化時の初期化処理 */
  init(viewer: Cesium.Viewer): Promise<void>;
  /** コントロール値変更時の更新処理 */
  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void;
  /** レイヤー無効化・削除時のクリーンアップ処理 */
  destroy(viewer: Cesium.Viewer): void;
}

export type LayerStatus = 'idle' | 'loading' | 'active' | 'error';

export interface LayerRuntimeState {
  id: string;
  layer: DisasterLayer;
  enabled: boolean;
  status: LayerStatus;
  errorMessage?: string;
  params: Record<string, unknown>;
}

export interface CameraPreset {
  id: string;
  label: string;
  description: string;
  longitude: number;
  latitude: number;
  height: number;
  headingDeg: number;
  pitchDeg: number;
}

export interface BaseMapOption {
  id: string;
  label: string;
  url: string;
  credit: string;
  minimumLevel?: number;
  maximumLevel: number;
}

export interface BuildingFloodProfile {
  buildingHeightMeters: number | null;
  storiesAboveGround: number | null;
  storiesEstimated: boolean;
  floodRankCode: number;
  floodDepthLabel: string;
  floodMaxMeters: number;
  floodSourceLabel: string;
  highTideRankCode: number;
  highTideDepthLabel: string;
  highTideMaxMeters: number;
}

export interface PickedFeatureInfo {
  title: string;
  subtitle?: string;
  layerHint?: string;
  properties: Array<{ key: string; value: string }>;
  /** クリック地点の地理座標（3D建物等の垂直避難チェックや診断用） */
  pickedPosition?: {
    longitude: number;
    latitude: number;
  };
  /** PLATEAU 3D建築物クリック時の公式浸水ランク・高さ情報 */
  buildingFloodProfile?: BuildingFloodProfile;
  /** 避難所マーカークリック時の地上視点移動用座標 */
  groundViewTarget?: {
    longitude: number;
    latitude: number;
    label: string;
  };
}

export interface ClickedElevationInfo {
  longitude: number;
  latitude: number;
  screenX: number;
  screenY: number;
  status: 'loading' | 'ready' | 'error';
  elevationMeters: number | null;
  sourceLabel?: string;
  reliability: DataReliability;
  hint?: string;
}
