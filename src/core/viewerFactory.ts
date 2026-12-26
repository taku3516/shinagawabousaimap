import * as Cesium from 'cesium';
import { BASE_MAP_OPTIONS, CAMERA_PRESETS } from '../config/appConfig';
import type {
  BaseMapOption,
  BuildingFloodProfile,
  CameraPreset,
  PickedFeatureInfo,
} from './types';

/** 日本域のバウンディングボックス（地理院タイルの範囲外404リクエストを防止） */
const JAPAN_BOUNDS = Cesium.Rectangle.fromDegrees(122.0, 20.0, 154.0, 46.0);

/** 品川区周辺のバウンディングボックス（ハザードタイルの不要リクエストを防止） */
export const SHINAGAWA_TILE_BOUNDS = Cesium.Rectangle.fromDegrees(
  139.67,
  35.56,
  139.80,
  35.65
);

function createBaseMapProvider(option: BaseMapOption): Cesium.UrlTemplateImageryProvider {
  const provider = new Cesium.UrlTemplateImageryProvider({
    url: option.url,
    credit: new Cesium.Credit(option.credit),
    minimumLevel: option.minimumLevel ?? 5,
    maximumLevel: option.maximumLevel,
    rectangle: JAPAN_BOUNDS,
  });
  provider.errorEvent.addEventListener((err) => {
    err.retry = false;
  });
  return provider;
}

/**
 * Cesium Ionトークン不要で動作するCesium.Viewerを生成します。
 * デフォルトのベースマップには国土地理院タイルを使用します。
 */
export function createCesiumViewer(container: HTMLElement): Cesium.Viewer {
  const defaultBaseMap = BASE_MAP_OPTIONS[0];
  const baseImageryProvider = createBaseMapProvider(defaultBaseMap);

  const viewer = new Cesium.Viewer(container, {
    baseLayer: new Cesium.ImageryLayer(baseImageryProvider),
    terrainProvider: new Cesium.EllipsoidTerrainProvider(),
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    fullscreenButton: false,
    vrButton: false,
    geocoder: false,
    homeButton: false,
    infoBox: false,
    sceneModePicker: false,
    selectionIndicator: false,
    navigationHelpButton: false,
    shadows: false,
    requestRenderMode: false,
  });

  // シーンの見た目を調整
  viewer.scene.globe.depthTestAgainstTerrain = false;
  viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0f172a');
  if (viewer.scene.skyAtmosphere) {
    viewer.scene.skyAtmosphere.brightnessShift = -0.1;
  }
  viewer.scene.fog.enabled = true;
  viewer.scene.fog.density = 0.00018;

  // 初期カメラ位置を品川区全景に設定
  const initialPreset = CAMERA_PRESETS[0];
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(
      initialPreset.longitude,
      initialPreset.latitude,
      initialPreset.height
    ),
    orientation: {
      heading: Cesium.Math.toRadians(initialPreset.headingDeg),
      pitch: Cesium.Math.toRadians(initialPreset.pitchDeg),
      roll: 0,
    },
  });

  return viewer;
}

/**
 * ベースマップ（最背面レイヤー）を差し替える
 */
export function applyBaseMap(viewer: Cesium.Viewer, option: BaseMapOption): void {
  if (viewer.isDestroyed()) return;

  const layers = viewer.imageryLayers;
  if (layers.length > 0) {
    layers.remove(layers.get(0), true);
  }

  const provider = createBaseMapProvider(option);
  layers.addImageryProvider(provider, 0);
}

/**
 * カメラを指定プリセットへスムーズに移動
 */
export function flyToPreset(viewer: Cesium.Viewer, preset: CameraPreset): void {
  if (viewer.isDestroyed()) return;

  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(
      preset.longitude,
      preset.latitude,
      preset.height
    ),
    orientation: {
      heading: Cesium.Math.toRadians(preset.headingDeg),
      pitch: Cesium.Math.toRadians(preset.pitchDeg),
      roll: 0,
    },
    duration: 1.4,
  });
}

/**
 * 避難所の地上視点（一人称・歩行目線：地上高約2m、やや見上げるアングル）へカメラをスムーズに移動
 */
export function flyToGroundView(
  viewer: Cesium.Viewer,
  longitude: number,
  latitude: number
): void {
  if (viewer.isDestroyed()) return;

  // 避難所座標から南西方向へ約28mオフセットした歩行目線位置（地上高2.2m）から施設を見上げる
  const offsetLat = -0.0002;
  const offsetLon = -0.00022;

  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(
      longitude + offsetLon,
      latitude + offsetLat,
      2.2
    ),
    orientation: {
      heading: Cesium.Math.toRadians(42),
      pitch: Cesium.Math.toRadians(10),
      roll: 0,
    },
    duration: 1.6,
  });
}

/**
 * 画面上のクリック位置から地理座標（経度・緯度）を取得
 */
export function pickCoordinatesAt(
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2
): { longitude: number; latitude: number } | null {
  if (viewer.isDestroyed()) return null;

  let cartesian: Cesium.Cartesian3 | undefined;
  if (viewer.scene.pickPositionSupported) {
    const pickedPos = viewer.scene.pickPosition(position);
    if (Cesium.defined(pickedPos)) {
      cartesian = pickedPos;
    }
  }
  if (!cartesian) {
    const ellipsoidPos = viewer.camera.pickEllipsoid(
      position,
      viewer.scene.globe.ellipsoid
    );
    if (Cesium.defined(ellipsoidPos)) {
      cartesian = ellipsoidPos;
    }
  }
  if (!cartesian) return null;

  const carto = Cesium.Cartographic.fromCartesian(cartesian);
  return {
    longitude: Cesium.Math.toDegrees(carto.longitude),
    latitude: Cesium.Math.toDegrees(carto.latitude),
  };
}

function decodeFloodRankMeta(
  rankCode: number | null,
  isHighTide: boolean
): { label: string; maxMeters: number | null } {
  if (rankCode === null) return { label: 'データ欠損', maxMeters: null };
  if (rankCode === 0) return { label: '浸水想定区域外', maxMeters: 0 };
  if (rankCode === 1) {
    return isHighTide
      ? { label: '1.0m未満（床下〜1階床上）', maxMeters: 1.0 }
      : { label: '0.5m未満（床下浸水目安）', maxMeters: 0.5 };
  }
  if (rankCode === 2) {
    return isHighTide
      ? { label: '1.0m〜3.0m（1階床上〜軒下）', maxMeters: 3.0 }
      : { label: '0.5m〜3.0m（1階床上浸水）', maxMeters: 3.0 };
  }
  if (rankCode === 3) {
    return { label: '3.0m〜5.0m（2階浸水相当）', maxMeters: 5.0 };
  }
  if (rankCode === 4) {
    return { label: '5.0m〜10.0m（3〜4階浸水相当）', maxMeters: 10.0 };
  }
  if (rankCode === 5) {
    return { label: '10.0m〜20.0m（5階以上浸水相当）', maxMeters: 20.0 };
  }
  return { label: '20.0m以上', maxMeters: 20.0 };
}

function toFiniteNumber(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toFloodRank(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const rank = toFiniteNumber(value);
  return rank !== null && Number.isInteger(rank) && rank >= 0 ? rank : null;
}

export function extractBuildingFloodProfile(
  feature: Pick<Cesium.Cesium3DTileFeature, 'getProperty'>
): BuildingFloodProfile | undefined {
  const height =
    toFiniteNumber(feature.getProperty('計測高さ')) ??
    toFiniteNumber(feature.getProperty('measuredHeight')) ??
    toFiniteNumber(feature.getProperty('高さ'));
  const rawStories =
    toFiniteNumber(feature.getProperty('地上階数')) ??
    toFiniteNumber(feature.getProperty('storeysAboveGround'));

  const kJonan =
    '城南地区河川流域（都道府県管理区間）_L2（想定最大規模）_浸水ランクコード';
  const kMeguro =
    '古川水系渋谷川・古川・目黒川水系目黒川・呑川水系呑川・立会川水系立会川・内川水系内川（都道府県管理区間）_L2（想定最大規模）_浸水ランクコード';
  const kTamagawa =
    '多摩川水系多摩川・浅川・大栗川（国管理区間）_L2（想定最大規模）_浸水ランクコード';
  const kHtd =
    '高潮浸水想定_東京都高潮浸水想定区域図（令和6年12月19日）_浸水ランクコード';

  const rJonan = toFloodRank(feature.getProperty(kJonan));
  const rMeguro = toFloodRank(feature.getProperty(kMeguro));
  const rTamagawa = toFloodRank(feature.getProperty(kTamagawa));
  const rHtd = toFloodRank(feature.getProperty(kHtd));

  // 建物高さも浸水ランク属性もない3D地物（洪水ポリゴン単体など）は対象外
  if (height === null && rawStories === null &&
      [rJonan, rMeguro, rTamagawa, rHtd].every((rank) => rank === null)) {
    return undefined;
  }

  const candidates = [
    { rank: rMeguro, label: '目黒川・立会川等 L2想定' },
    { rank: rJonan, label: '城南地区河川流域 L2想定' },
    { rank: rTamagawa, label: '多摩川水系 L2想定' },
  ];
  // 区域外はすべての対象河川に明示的な 0 がある場合だけ。
  // 一部欠損でも取得済みの浸水ランクは表示する。
  const floodDataIncomplete = candidates.some(({ rank }) => rank === null);
  let floodRankCode = floodDataIncomplete ? null : 0;
  let floodSourceLabel = '河川洪水L2';
  for (const c of candidates) {
    if (c.rank !== null && c.rank > (floodRankCode ?? 0)) {
      floodRankCode = c.rank;
      floodSourceLabel = c.label;
    }
  }

  const floodMeta = decodeFloodRankMeta(floodRankCode, false);
  const htdMeta = decodeFloodRankMeta(rHtd, true);

  let storiesAboveGround: number | null = rawStories !== null && rawStories > 0 ? Math.round(rawStories) : null;
  let storiesEstimated = false;
  if (storiesAboveGround === null && height !== null && height > 0) {
    storiesAboveGround = Math.max(1, Math.round(height / 3.2));
    storiesEstimated = true;
  }

  return {
    buildingHeightMeters: height,
    storiesAboveGround,
    storiesEstimated,
    floodDepthLabel: floodMeta.label,
    floodMaxMeters: floodMeta.maxMeters,
    floodSourceLabel,
    floodDataIncomplete,
    highTideDepthLabel: htdMeta.label,
    highTideMaxMeters: htdMeta.maxMeters,
  };
}

/**
 * 3D空間上のクリック位置から地物情報（PLATEAU建物 / 浸水モデル / 避難所 / 緊急輸送道路 等）を抽出
 */
export function pickFeatureInfo(
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2
): PickedFeatureInfo | null {
  const picked = viewer.scene.pick(position);
  if (!Cesium.defined(picked)) return null;

  // 1. Cesium 3D Tiles Feature (PLATEAU 建築物 / 洪水3D / 高潮3D)
  if (picked instanceof Cesium.Cesium3DTileFeature) {
    const propertyIds = picked.getPropertyIds();
    const properties: Array<{ key: string; value: string }> = [];

    for (const propId of propertyIds) {
      const val = picked.getProperty(propId);
      if (val === undefined || val === null || val === '') continue;
      if (typeof val === 'object') continue;
      properties.push({ key: propId, value: String(val) });
    }

    const nameVal =
      picked.getProperty('名称') ||
      picked.getProperty('name') ||
      picked.getProperty('gml_id');
    const usageVal =
      picked.getProperty('用途') ||
      picked.getProperty('usage') ||
      picked.getProperty('浸水ランク');

    const pickedPos = pickCoordinatesAt(viewer, position) ?? undefined;
    const buildingFloodProfile = extractBuildingFloodProfile(picked);

    return {
      title: nameVal ? String(nameVal) : '3D都市モデル地物',
      subtitle: usageVal ? String(usageVal) : 'PLATEAU 3D Tiles',
      layerHint: 'PLATEAU 3D',
      properties: properties.slice(0, 14),
      pickedPosition: pickedPos,
      buildingFloodProfile,
    };
  }

  // 2. Cesium Entity (避難所 / 緊急輸送道路 / 地震危険度エリア / 液状化 / 火災延焼 等)
  if (picked.id && picked.id instanceof Cesium.Entity) {
    const entity = picked.id;
    const properties: Array<{ key: string; value: string }> = [];
    const now = Cesium.JulianDate.now();

    if (entity.properties) {
      const names = entity.properties.propertyNames;
      for (const name of names) {
        if (name.startsWith('_')) continue;
        const prop = entity.properties[name];
        const val = prop?.getValue(now);
        if (val === undefined || val === null || val === '') continue;
        properties.push({ key: name, value: String(val) });
      }
    }

    const subtitleProp =
      entity.properties?.['施設の種類']?.getValue(now) ||
      entity.properties?.['区分']?.getValue(now) ||
      entity.properties?.['種別']?.getValue(now);

    const isShelter = Boolean(entity.properties?.['_isShelter']?.getValue(now));
    const shelterLon = entity.properties?.['_lon']?.getValue(now);
    const shelterLat = entity.properties?.['_lat']?.getValue(now);

    return {
      title: entity.name || '選択された地物',
      subtitle: subtitleProp ? String(subtitleProp) : undefined,
      properties,
      groundViewTarget:
        isShelter &&
        typeof shelterLon === 'number' &&
        typeof shelterLat === 'number'
          ? {
              longitude: shelterLon,
              latitude: shelterLat,
              label: entity.name || '選択した避難所',
            }
          : undefined,
    };
  }

  return null;
}
