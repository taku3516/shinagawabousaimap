import * as Cesium from 'cesium';

export interface VerticalEvacVisualState {
  longitude: number;
  latitude: number;
  waterDepthMeters: number;
  floorHeightMeters: number;
  floorNumber: number;
  isSubmerged: boolean;
  hazardType: 'flood' | 'hightide';
}

/**
 * 選択した建物の周囲に3D浸水面と居住階リングマーカーを描画し、
 * 浸水深と居住階の高さ関係を3D空間上で直感的に可視化するレンダラー
 */
export class VerticalEvacRenderer {
  private dataSource: Cesium.CustomDataSource | null = null;
  private animFrameId: number | null = null;

  private ensureDataSource(viewer: Cesium.Viewer): Cesium.CustomDataSource {
    if (this.dataSource && viewer.dataSources.contains(this.dataSource)) {
      return this.dataSource;
    }
    this.dataSource = new Cesium.CustomDataSource('vertical-evac-sim');
    void viewer.dataSources.add(this.dataSource);
    return this.dataSource;
  }

  /**
   * 指定された水深と居住階マーカーを3D空間に描画
   */
  render(viewer: Cesium.Viewer, state: VerticalEvacVisualState): void {
    if (viewer.isDestroyed()) return;
    const ds = this.ensureDataSource(viewer);
    ds.entities.removeAll();

    const pos = Cesium.Cartesian3.fromDegrees(state.longitude, state.latitude);
    const waterColor =
      state.hazardType === 'hightide'
        ? Cesium.Color.fromCssColorString('#a855f7').withAlpha(0.42)
        : Cesium.Color.fromCssColorString('#0ea5e9').withAlpha(0.45);
    const waterOutline =
      state.hazardType === 'hightide'
        ? Cesium.Color.fromCssColorString('#d8b4fe').withAlpha(0.9)
        : Cesium.Color.fromCssColorString('#7dd3fc').withAlpha(0.9);

    // 1. 周囲の3D浸水面（半径55mの円柱ボリューム）
    if (state.waterDepthMeters > 0.05) {
      ds.entities.add({
        name: '3D浸水シミュレーション水面',
        position: Cesium.Cartesian3.fromDegrees(
          state.longitude,
          state.latitude,
          state.waterDepthMeters / 2
        ),
        cylinder: {
          length: state.waterDepthMeters,
          topRadius: 55,
          bottomRadius: 55,
          material: waterColor,
          outline: true,
          outlineColor: waterOutline,
          outlineWidth: 1.5,
        },
      });
    }

    // 2. 居住階の高さインジケーターリング（半径24m）
    const floorColor = state.isSubmerged
      ? Cesium.Color.fromCssColorString('#ef4444')
      : Cesium.Color.fromCssColorString('#22c55e');

    ds.entities.add({
      name: `居住階目安（${state.floorNumber}階・地上約${state.floorHeightMeters.toFixed(1)}m）`,
      position: pos,
      ellipse: {
        semiMajorAxis: 24,
        semiMinorAxis: 24,
        height: state.floorHeightMeters,
        extrudedHeight: state.floorHeightMeters + 0.45,
        material: floorColor.withAlpha(0.55),
        outline: true,
        outlineColor: floorColor,
        outlineWidth: 2,
      },
    });

    // 3. 居住階ラベル
    ds.entities.add({
      position: Cesium.Cartesian3.fromDegrees(
        state.longitude,
        state.latitude,
        Math.max(state.floorHeightMeters, state.waterDepthMeters) + 4
      ),
      label: {
        text: state.isSubmerged
          ? `${state.floorNumber}階（約${state.floorHeightMeters.toFixed(1)}m）⚠ 浸水到達（水位 ${state.waterDepthMeters.toFixed(1)}m）`
          : `${state.floorNumber}階（約${state.floorHeightMeters.toFixed(1)}m）✓ 水位 ${state.waterDepthMeters.toFixed(1)}m より上`,
        font: 'bold 12px "Hiragino Sans", "Noto Sans JP", sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
        outlineWidth: 4,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: floorColor.withAlpha(0.85),
        backgroundPadding: new Cesium.Cartesian2(8, 5),
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  }

  /**
   * 0mから目標水深まで滑らかに水位上昇するアニメーションを再生
   */
  animateWaterRise(
    viewer: Cesium.Viewer,
    targetState: VerticalEvacVisualState,
    onProgress?: (currentDepth: number) => void,
    onComplete?: () => void
  ): void {
    this.stopAnimation();
    if (viewer.isDestroyed()) return;

    const targetDepth = Math.max(0.2, targetState.waterDepthMeters);
    const durationMs = 2200;
    const startTime = performance.now();

    const step = (now: number) => {
      if (viewer.isDestroyed()) {
        this.stopAnimation();
        return;
      }
      const t = Math.min(1, (now - startTime) / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      const currentDepth = targetDepth * eased;
      const isSubmerged = currentDepth >= targetState.floorHeightMeters;

      this.render(viewer, {
        ...targetState,
        waterDepthMeters: currentDepth,
        isSubmerged,
      });
      onProgress?.(currentDepth);

      if (t < 1) {
        this.animFrameId = window.requestAnimationFrame(step);
      } else {
        this.animFrameId = null;
        onComplete?.();
      }
    };

    this.animFrameId = window.requestAnimationFrame(step);
  }

  stopAnimation(): void {
    if (this.animFrameId !== null) {
      window.cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  clear(viewer: Cesium.Viewer | null): void {
    this.stopAnimation();
    if (this.dataSource) {
      this.dataSource.entities.removeAll();
      if (viewer && !viewer.isDestroyed() && viewer.dataSources.contains(this.dataSource)) {
        viewer.dataSources.remove(this.dataSource, true);
      }
      this.dataSource = null;
    }
  }
}
