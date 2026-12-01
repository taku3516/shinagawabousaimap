import * as Cesium from 'cesium';

export interface CurrentLocationCoords {
  longitude: number;
  latitude: number;
  accuracyMeters: number;
}

/**
 * Google Maps 風の現在地マーカー（青いドット＋半透明の精度円）を
 * Cesium.CustomDataSource で描画・更新するレンダラー
 */
export class CurrentLocationRenderer {
  private dataSource: Cesium.CustomDataSource | null = null;

  show(viewer: Cesium.Viewer, coords: CurrentLocationCoords): void {
    if (viewer.isDestroyed()) return;

    if (!this.dataSource) {
      this.dataSource = new Cesium.CustomDataSource('current-location');
      void viewer.dataSources.add(this.dataSource);
    }

    this.dataSource.entities.removeAll();

    const { longitude, latitude, accuracyMeters } = coords;
    const clampedRadius = Math.min(Math.max(accuracyMeters || 30, 18), 400);

    // 精度円（半透明ブルー）
    this.dataSource.entities.add({
      id: 'current-location-accuracy',
      position: Cesium.Cartesian3.fromDegrees(longitude, latitude, 1.5),
      ellipse: {
        semiMinorAxis: clampedRadius,
        semiMajorAxis: clampedRadius,
        height: 1.5,
        material: Cesium.Color.fromCssColorString('#3b82f6').withAlpha(0.22),
        outline: false,
      },
    });

    // 現在地ドット（白枠＋ブルー）＋ラベル
    this.dataSource.entities.add({
      id: 'current-location-dot',
      name: '現在地',
      position: Cesium.Cartesian3.fromDegrees(longitude, latitude, 6),
      point: {
        pixelSize: 15,
        color: Cesium.Color.fromCssColorString('#2563eb'),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 3.5,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: '現在地',
        font: 'bold 12px "Hiragino Sans", "Yu Gothic", sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#1e3a8a'),
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(0, -22),
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#1d4ed8').withAlpha(0.88),
        backgroundPadding: new Cesium.Cartesian2(7, 3),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      properties: {
        __title: '現在地（GPS / ブラウザ位置情報）',
        __subtitle: `精度目安: ±${Math.round(accuracyMeters)}m`,
        __groundView: true,
        __lon: longitude,
        __lat: latitude,
        緯度: latitude.toFixed(6),
        経度: longitude.toFixed(6),
        測位精度: `約 ±${Math.round(accuracyMeters)} m`,
      },
    });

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

/**
 * 座標が品川区のおおよその範囲内かどうかを判定
 */
export function isWithinShinagawaRoughBounds(
  longitude: number,
  latitude: number
): boolean {
  return (
    longitude >= 139.685 &&
    longitude <= 139.775 &&
    latitude >= 35.58 &&
    latitude <= 35.64
  );
}
