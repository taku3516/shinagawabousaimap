import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import { createGsiImageryProvider } from '../../core/imageryHelper';
import type { DisasterLayer } from '../../core/types';

/**
 * 高潮浸水想定区域 3Dレイヤー（令和6年12月 東京都公表版 PLATEAU 3D Tiles + 国土地理院高潮タイル）
 * 品川区の臨海部（東品川・天王洲・勝島・八潮・東大井）の高潮リスクを立体可視化
 */
export class HighTide3DLayer implements DisasterLayer {
  readonly id = 'hightide-3d';
  readonly name = '高潮浸水想定区域（令和6年改定・3D）';
  readonly category = 'water' as const;
  readonly description =
    '東京湾での想定最大規模の高潮（令和6年12月公表版）による臨海部・運河周辺の浸水想定を3D表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '東京都高潮浸水想定区域図（令和6年12月改定）/ PLATEAU・国土地理院',
    sourceUrl: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/1009491/1003346/1003349.html',
    dataNote: '令和6年12月公表版のPLATEAU高潮3D Tilesおよび国土地理院高潮ラスタタイル実データを使用しています。',
  };
  readonly attribution = '東京都 / Project PLATEAU / 国土地理院';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '不透明度',
      min: 0.1,
      max: 0.95,
      step: 0.05,
      defaultValue: 0.7,
    },
    {
      type: 'toggle' as const,
      key: 'show3DModel',
      label: 'PLATEAU 3D水面モデルを表示',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'showGsiTile',
      label: '国土地理院 高潮浸水深タイルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '5.0m以上', color: '#9333ea' },
    { label: '3.0m〜5.0m', color: '#ec4899' },
    { label: '1.0m〜3.0m', color: '#fb7185' },
    { label: '0.5m〜1.0m', color: '#fda4af' },
    { label: '0.5m未満', color: '#fde047' },
  ];

  private tileset: Cesium.Cesium3DTileset | null = null;
  private imageryLayer: Cesium.ImageryLayer | null = null;

  async init(viewer: Cesium.Viewer): Promise<void> {
    const provider = createGsiImageryProvider({
      url: DATA_SOURCES.gsiHazard.highTide,
      minimumLevel: 10,
      maximumLevel: 17,
      credit: '国土地理院 高潮浸水想定区域',
    });
    this.imageryLayer = viewer.imageryLayers.addImageryProvider(provider);

    const tileset = await Cesium.Cesium3DTileset.fromUrl(
      DATA_SOURCES.plateau.highTide3D,
      { maximumScreenSpaceError: 16 }
    );
    if (viewer.isDestroyed()) {
      tileset.destroy();
      return;
    }
    this.tileset = tileset;
    viewer.scene.primitives.add(this.tileset);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.7;
    const show3DModel =
      typeof params.show3DModel === 'boolean' ? params.show3DModel : true;
    const showGsiTile =
      typeof params.showGsiTile === 'boolean' ? params.showGsiTile : true;

    if (this.imageryLayer) {
      this.imageryLayer.show = showGsiTile;
      this.imageryLayer.alpha = opacity;
    }

    if (this.tileset) {
      this.tileset.show = show3DModel;
      this.tileset.style = new Cesium.Cesium3DTileStyle({
        color: `color('#a855f7', ${Math.max(0.15, opacity * 0.75)})`,
      });
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (this.tileset && !viewer.isDestroyed()) {
      viewer.scene.primitives.remove(this.tileset);
    }
    if (this.imageryLayer && !viewer.isDestroyed()) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
    }
    this.tileset = null;
    this.imageryLayer = null;
  }
}
