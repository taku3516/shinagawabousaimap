import * as Cesium from 'cesium';

export interface UserPin {
  id: string;
  name: string;
  tags: string[];
  color: string;
  note: string;
  longitude: number;
  latitude: number;
  /** ピン単体の常時表示設定（未指定は true 扱い） */
  visible?: boolean;
  createdAt: string;
}

export interface PinVisibilityPrefs {
  /** マイピン全体のマスター表示スイッチ（個別設定を保ったまま一括で隠す用） */
  globalVisible: boolean;
  /** 非表示に設定されたタグ名一覧 */
  hiddenTags: string[];
}

export const DEFAULT_PIN_TAGS = [
  '自宅',
  '勤務先',
  '学校',
  '家族',
  '集合場所',
  '備蓄',
] as const;

export const PIN_COLOR_OPTIONS = [
  { label: 'ピンク', value: '#f43f5e' },
  { label: 'オレンジ', value: '#f97316' },
  { label: 'イエロー', value: '#eab308' },
  { label: 'グリーン', value: '#22c55e' },
  { label: 'ブルー', value: '#3b82f6' },
  { label: 'パープル', value: '#a855f7' },
] as const;

const STORAGE_KEY = 'shinagawa-bousai-user-pins-v1';
const VISIBILITY_STORAGE_KEY = 'shinagawa-bousai-pin-visibility-v1';

export function loadUserPins(): UserPin[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is UserPin =>
          p &&
          typeof p.id === 'string' &&
          typeof p.name === 'string' &&
          typeof p.longitude === 'number' &&
          typeof p.latitude === 'number' &&
          Array.isArray(p.tags)
      )
      .map((p) => ({
        ...p,
        visible: p.visible !== false,
      }));
  } catch {
    return [];
  }
}

export function saveUserPins(pins: UserPin[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pins));
  } catch {
    // ストレージ容量超過やプライベートモード時は無視
  }
}

export function loadPinVisibilityPrefs(): PinVisibilityPrefs {
  try {
    const raw = window.localStorage.getItem(VISIBILITY_STORAGE_KEY);
    if (!raw) return { globalVisible: true, hiddenTags: [] };
    const parsed = JSON.parse(raw) as Partial<PinVisibilityPrefs>;
    return {
      globalVisible: parsed.globalVisible !== false,
      hiddenTags: Array.isArray(parsed.hiddenTags)
        ? parsed.hiddenTags.filter((t): t is string => typeof t === 'string')
        : [],
    };
  } catch {
    return { globalVisible: true, hiddenTags: [] };
  }
}

export function savePinVisibilityPrefs(prefs: PinVisibilityPrefs): void {
  try {
    window.localStorage.setItem(VISIBILITY_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

/**
 * マスター設定・ピン単体設定・タグ設定を踏まえて、
 * そのピンを現在マップ上に描画すべきか判定する
 */
export function isPinEffectivelyVisible(
  pin: UserPin,
  prefs: PinVisibilityPrefs
): boolean {
  if (!prefs.globalVisible) return false;
  if (pin.visible === false) return false;
  if (
    pin.tags.length > 0 &&
    pin.tags.some((t) => prefs.hiddenTags.includes(t))
  ) {
    return false;
  }
  return true;
}

/**
 * 自作ピンを Cesium.Viewer 上に3Dピン＋垂直ポール＋ラベルとして同期描画するクラス
 */
export class UserPinRenderer {
  private entities: Cesium.Entity[] = [];

  sync(viewer: Cesium.Viewer, pins: UserPin[]): void {
    if (viewer.isDestroyed()) return;

    this.clear(viewer);

    const created: Cesium.Entity[] = [];
    for (const pin of pins) {
      const color = Cesium.Color.fromCssColorString(pin.color || '#f43f5e');
      const pinHeight = 85;
      const tagText = pin.tags.length > 0 ? pin.tags.join(', ') : 'タグなし';

      const entity = viewer.entities.add({
        name: pin.name,
        position: Cesium.Cartesian3.fromDegrees(
          pin.longitude,
          pin.latitude,
          pinHeight
        ),
        point: {
          pixelSize: 14,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([
            pin.longitude,
            pin.latitude,
            0,
            pin.longitude,
            pin.latitude,
            pinHeight,
          ]),
          width: 2.5,
          material: color.withAlpha(0.85),
        },
        label: {
          text: pin.tags.length > 0 ? `${pin.name} [${pin.tags[0]}]` : pin.name,
          font: '700 12px "Hiragino Sans", "Yu Gothic", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
          outlineWidth: 3.5,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          種別: 'マイピン（自作マーカー）',
          タグ: tagText,
          メモ: pin.note || 'なし',
          緯度経度: `${pin.latitude.toFixed(5)}, ${pin.longitude.toFixed(5)}`,
          _isShelter: true, // 地上視点移動ボタンを有効化
          _lon: pin.longitude,
          _lat: pin.latitude,
        },
      });

      created.push(entity);
    }

    this.entities = created;
    viewer.scene.requestRender();
  }

  clear(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const e of this.entities) {
        viewer.entities.remove(e);
      }
    }
    this.entities = [];
  }
}
