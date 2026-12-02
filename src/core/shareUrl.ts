import * as Cesium from 'cesium';

export interface SharedViewParams {
  lon: number;
  lat: number;
  height: number;
  headingDeg: number;
  pitchDeg: number;
  layers?: string[];
}

/**
 * 現在のカメラ視点とON中のレイヤーIDを共有URLとして生成する
 */
export function buildShareUrl(
  viewer: Cesium.Viewer | null,
  enabledLayerIds: string[]
): string {
  const url = new URL(window.location.href);
  url.search = '';

  if (viewer && !viewer.isDestroyed()) {
    const carto = viewer.camera.positionCartographic;
    if (carto) {
      url.searchParams.set('lon', Cesium.Math.toDegrees(carto.longitude).toFixed(5));
      url.searchParams.set('lat', Cesium.Math.toDegrees(carto.latitude).toFixed(5));
      url.searchParams.set('h', String(Math.round(carto.height)));
      url.searchParams.set(
        'hdg',
        String(Math.round(Cesium.Math.toDegrees(viewer.camera.heading)))
      );
      url.searchParams.set(
        'pitch',
        String(Math.round(Cesium.Math.toDegrees(viewer.camera.pitch)))
      );
    }
  }

  if (enabledLayerIds.length > 0) {
    url.searchParams.set('layers', enabledLayerIds.join(','));
  }

  return url.toString();
}

/**
 * URLクエリパラメータから共有された視点・レイヤー設定を復元する
 */
export function parseShareUrlParams(): SharedViewParams | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const lon = Number(params.get('lon'));
    const lat = Number(params.get('lat'));
    const height = Number(params.get('h'));
    const headingDeg = Number(params.get('hdg') ?? '0');
    const pitchDeg = Number(params.get('pitch') ?? '-45');
    const layersRaw = params.get('layers');

    const hasCamera =
      params.has('lon') &&
      params.has('lat') &&
      Number.isFinite(lon) &&
      Number.isFinite(lat) &&
      Number.isFinite(height) &&
      height > 0;

    const layers = layersRaw
      ? layersRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    if (!hasCamera && !layers) return null;

    return {
      lon: hasCamera ? lon : 139.7302,
      lat: hasCamera ? lat : 35.6092,
      height: hasCamera ? height : 3500,
      headingDeg: Number.isFinite(headingDeg) ? headingDeg : 0,
      pitchDeg: Number.isFinite(pitchDeg) ? pitchDeg : -45,
      layers,
    };
  } catch {
    return null;
  }
}
