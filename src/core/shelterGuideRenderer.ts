import * as Cesium from 'cesium';
import type { NearestShelter } from './hazardDiagnosisService';

/**
 * 診断地点から最寄り避難所（TOP 3）への3D直線ガイドラインと距離ラベルを
 * Cesium.CustomDataSource 上に描画するレンダラー
 */
export class ShelterGuideRenderer {
  private dataSource: Cesium.CustomDataSource | null = null;

  show(
    viewer: Cesium.Viewer,
    originLon: number,
    originLat: number,
    shelters: NearestShelter[]
  ): void {
    if (viewer.isDestroyed()) return;

    if (!this.dataSource) {
      this.dataSource = new Cesium.CustomDataSource('shelter-guide-lines');
      void viewer.dataSources.add(this.dataSource);
    }

    this.dataSource.entities.removeAll();

    const colors = ['#0017c1', '#3460fb', '#0ea5e9'];

    shelters.forEach((shelter, idx) => {
      const color = Cesium.Color.fromCssColorString(colors[idx] ?? '#3460fb');
      const midLon = (originLon + shelter.longitude) / 2;
      const midLat = (originLat + shelter.latitude) / 2;
      const arcHeight = 45 + idx * 14;
      const distText =
        shelter.distanceMeters >= 1000
          ? `${(shelter.distanceMeters / 1000).toFixed(2)}km`
          : `${shelter.distanceMeters}m`;

      // 3D アーチライン（出発点 → 中間浮上点 → 避難所）
      this.dataSource!.entities.add({
        id: `shelter-guide-line-${idx}`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights([
            originLon,
            originLat,
            18,
            midLon,
            midLat,
            arcHeight,
            shelter.longitude,
            shelter.latitude,
            24,
          ]),
          width: idx === 0 ? 4.5 : 3,
          material: new Cesium.PolylineDashMaterialProperty({
            color: color.withAlpha(idx === 0 ? 0.95 : 0.78),
            dashLength: 14,
          }),
        },
      });

      // 中間地点に順位・距離・方角ラベル
      this.dataSource!.entities.add({
        id: `shelter-guide-label-${idx}`,
        position: Cesium.Cartesian3.fromDegrees(midLon, midLat, arcHeight + 8),
        label: {
          text: `#${idx + 1} ${shelter.directionLabel} ${distText}`,
          font: '700 12px "BIZ UDPGothic", "Hiragino Sans", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#00118f'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          showBackground: true,
          backgroundColor: color.withAlpha(0.92),
          backgroundPadding: new Cesium.Cartesian2(7, 4),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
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
