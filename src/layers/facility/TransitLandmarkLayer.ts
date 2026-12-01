import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

/**
 * 品川区 鉄道・駅・ランドマークレイヤー（PLATEAU 2025年度版 GeoJSON / CZML）
 */
export class TransitLandmarkLayer implements DisasterLayer {
  readonly id = 'shinagawa-transit-landmarks';
  readonly name = '品川区 鉄道・駅・ランドマーク（PLATEAU）';
  readonly category = 'facility' as const;
  readonly description =
    'PLATEAU 2025年度版の鉄道線路（GeoJSON）・鉄道駅（CZML）・ランドマーク（CZML）をまとめて表示します。帰宅困難時の駅周辺把握や目印確認に役立ちます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '国土交通省 Project PLATEAU（2025年度版 品川区 鉄道・鉄道駅・ランドマーク）',
    sourceUrl: 'https://www.geospatial.jp/ckan/dataset/plateau-13109-shinagawa-ku-2025',
    dataNote:
      'PLATEAU公式配信の鉄道GeoJSON・駅CZML・ランドマークCZMLを読み込んでいます（CC BY 4.0）。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'showRailway',
      label: '鉄道路線（GeoJSON）を表示',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'showStations',
      label: '鉄道駅ラベル（CZML）を表示',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'showLandmarks',
      label: 'ランドマーク（CZML）を表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '鉄道路線ライン', color: '#38bdf8' },
    { label: '鉄道駅 / ランドマーク（CZML）', color: '#facc15' },
  ];

  private railwayDs: Cesium.GeoJsonDataSource | null = null;
  private stationDs: Cesium.CzmlDataSource | null = null;
  private landmarkDs: Cesium.CzmlDataSource | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const [railway, station, landmark] = await Promise.all([
      Cesium.GeoJsonDataSource.load(DATA_SOURCES.plateau.railwayGeoJson, {
        stroke: Cesium.Color.fromCssColorString('#38bdf8'),
        strokeWidth: 3,
        clampToGround: true,
      }),
      Cesium.CzmlDataSource.load(DATA_SOURCES.plateau.stationCzml),
      Cesium.CzmlDataSource.load(DATA_SOURCES.plateau.landmarkCzml),
    ]);

    if (viewer.isDestroyed()) return;

    this.railwayDs = railway;
    this.stationDs = station;
    this.landmarkDs = landmark;

    await Promise.all([
      viewer.dataSources.add(railway),
      viewer.dataSources.add(station),
      viewer.dataSources.add(landmark),
    ]);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const showRailway =
      typeof params.showRailway === 'boolean' ? params.showRailway : true;
    const showStations =
      typeof params.showStations === 'boolean' ? params.showStations : true;
    const showLandmarks =
      typeof params.showLandmarks === 'boolean' ? params.showLandmarks : true;

    if (this.railwayDs) this.railwayDs.show = showRailway;
    if (this.stationDs) this.stationDs.show = showStations;
    if (this.landmarkDs) this.landmarkDs.show = showLandmarks;
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      if (this.railwayDs) viewer.dataSources.remove(this.railwayDs, true);
      if (this.stationDs) viewer.dataSources.remove(this.stationDs, true);
      if (this.landmarkDs) viewer.dataSources.remove(this.landmarkDs, true);
    }
    this.railwayDs = null;
    this.stationDs = null;
    this.landmarkDs = null;
  }
}
