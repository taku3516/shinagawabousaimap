import * as Cesium from 'cesium';

export interface MeasurePoint {
  longitude: number;
  latitude: number;
  elevationMeters: number | null;
  loadingElevation: boolean;
}

/** 2点間の直線距離（m） */
export function calcMeasureDistanceMeters(
  a: { longitude: number; latitude: number },
  b: { longitude: number; latitude: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)));
}

/**
 * 2点間の距離・標高差計測のマーカー（A/B）および3Dラインを描画するレンダラー
 */
export class MeasureRenderer {
  private dataSource: Cesium.CustomDataSource | null = null;

  sync(
    viewer: Cesium.Viewer,
    pointA: MeasurePoint | null,
    pointB: MeasurePoint | null
  ): void {
    if (viewer.isDestroyed()) return;

    if (!pointA && !pointB) {
      this.clear(viewer);
      return;
    }

    if (!this.dataSource) {
      this.dataSource = new Cesium.CustomDataSource('measure-tool');
      void viewer.dataSources.add(this.dataSource);
    }

    this.dataSource.entities.removeAll();

    const addMarker = (
      id: string,
      label: string,
      pt: MeasurePoint,
      cssColor: string
    ) => {
      const color = Cesium.Color.fromCssColorString(cssColor);
      const elevStr =
        pt.elevationMeters !== null ? ` (${pt.elevationMeters.toFixed(1)}m)` : '';
      this.dataSource!.entities.add({
        id,
        position: Cesium.Cartesian3.fromDegrees(pt.longitude, pt.latitude, 14),
        point: {
          pixelSize: 14,
          color,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 3,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: `${label}${elevStr}`,
          font: '700 12px "BIZ UDPGothic", "Hiragino Sans", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#00118f'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -20),
          showBackground: true,
          backgroundColor: color.withAlpha(0.92),
          backgroundPadding: new Cesium.Cartesian2(7, 3),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    };

    if (pointA) addMarker('measure-a', '出発 A', pointA, '#0017c1');
    if (pointB) addMarker('measure-b', '到着 B', pointB, '#059669');

    if (pointA && pointB) {
      const dist = calcMeasureDistanceMeters(pointA, pointB);
      const midLon = (pointA.longitude + pointB.longitude) / 2;
      const midLat = (pointA.latitude + pointB.latitude) / 2;
      const distStr =
        dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${dist} m`;

      this.dataSource.entities.add({
        id: 'measure-line',
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([
            pointA.longitude,
            pointA.latitude,
            14,
            midLon,
            midLat,
            34,
            pointB.longitude,
            pointB.latitude,
            14,
          ]),
          width: 4,
          material: Cesium.Color.fromCssColorString('#0017c1').withAlpha(0.92),
        },
      });

      this.dataSource.entities.add({
        id: 'measure-mid-label',
        position: Cesium.Cartesian3.fromDegrees(midLon, midLat, 42),
        label: {
          text: distStr,
          font: '800 13px "BIZ UDPGothic", "Hiragino Sans", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#00118f'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#0017c1').withAlpha(0.95),
          backgroundPadding: new Cesium.Cartesian2(8, 4),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }

    viewer.scene.requestRender();
  }

  clear(viewer: Cesium.Viewer | null): void {
    if (this.dataSource && viewer && !viewer.isDestroyed()) {
      viewer.dataSources.remove(this.dataSource, true);
      viewer.scene.requestRender();
    }
    this.dataSource = null;
  }
}
