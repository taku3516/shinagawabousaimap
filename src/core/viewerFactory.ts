import * as Cesium from 'cesium';
import { BASE_MAP_OPTIONS, CAMERA_PRESETS } from '../config/appConfig';
import type { BaseMapOption, CameraPreset, PickedFeatureInfo } from './types';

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

    return {
      title: nameVal ? String(nameVal) : '3D都市モデル地物',
      subtitle: usageVal ? String(usageVal) : 'PLATEAU 3D Tiles',
      layerHint: 'PLATEAU 3D',
      properties: properties.slice(0, 14),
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
