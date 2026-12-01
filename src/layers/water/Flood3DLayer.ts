import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import { createGsiImageryProvider } from '../../core/imageryHelper';
import type { DisasterLayer } from '../../core/types';

type FloodScenario =
  | 'jonan_l2'
  | 'meguro_l2'
  | 'meguro_l1'
  | 'tamagawa_l2'
  | 'koto_l2';

/**
 * 洪水浸水想定区域 3Dレイヤー
 * PLATEAU 2025年版 洪水3D Tiles（城南地区・目黒川/立会川・多摩川）＋
 * 国土地理院 重ねるハザードマップ（洪水浸水想定区域 L2）タイルの重畳表示に対応
 */
export class Flood3DLayer implements DisasterLayer {
  readonly id = 'flood-3d';
  readonly name = '洪水浸水想定区域（3D + タイル）';
  readonly category = 'water' as const;
  readonly description =
    '城南地区河川（目黒川・立会川等）や多摩川氾濫時の想定浸水深を3Dモデルおよびハザードタイルで立体表示します。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: 'Project PLATEAU 洪水3D Tiles / 国土地理院ハザードマップポータル',
    sourceUrl: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/1009491/1003346/1003349.html',
    dataNote: '2025年度版PLATEAU公式洪水3D Tilesと国土地理院重ねるハザードマップ実データを重畳表示しています。',
  };
  readonly attribution = '国土交通省 Project PLATEAU / 国土地理院ハザードマップ';
  readonly enabledDefault = true;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'scenario',
      label: '対象河川・規模シナリオ',
      options: [
        { label: '城南地区河川流域（想定最大規模 L2）', value: 'jonan_l2' },
        { label: '目黒川・立会川・古川水系（想定最大規模 L2）', value: 'meguro_l2' },
        { label: '目黒川・立会川・古川水系（計画規模 L1）', value: 'meguro_l1' },
        { label: '多摩川水系（想定最大規模 L2）', value: 'tamagawa_l2' },
        { label: '江東内部河川流域（想定最大規模 L2）', value: 'koto_l2' },
      ],
      defaultValue: 'jonan_l2',
    },
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '浸水レイヤー不透明度',
      min: 0.1,
      max: 0.95,
      step: 0.05,
      defaultValue: 0.68,
    },
    {
      type: 'toggle' as const,
      key: 'showGsiTile',
      label: '国土地理院 洪水ハザードタイル重畳',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '5.0m以上（3階浸水相当）', color: '#dc2626' },
    { label: '3.0m〜5.0m（2階浸水相当）', color: '#f97316' },
    { label: '0.5m〜3.0m（1階床上浸水）', color: '#facc15' },
    { label: '0.5m未満（床下浸水）', color: '#38bdf8' },
  ];

  private tileset: Cesium.Cesium3DTileset | null = null;
  private imageryLayer: Cesium.ImageryLayer | null = null;
  private currentScenario: FloodScenario = 'jonan_l2';
  private loadingToken = 0;

  async init(viewer: Cesium.Viewer): Promise<void> {
    // 1. 国土地理院 洪水ハザードタイル（広域の視覚補完）
    const provider = createGsiImageryProvider({
      url: DATA_SOURCES.gsiHazard.floodL2,
      minimumLevel: 10,
      maximumLevel: 17,
      credit: '国土地理院 ハザードマップポータルサイト',
    });
    this.imageryLayer = viewer.imageryLayers.addImageryProvider(provider);
    this.imageryLayer.alpha = 0.65;

    // 2. PLATEAU 3D 洪水浸水モデル
    await this.loadTileset(viewer, this.currentScenario);
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const scenario = (params.scenario as FloodScenario) || 'jonan_l2';
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.68;
    const showGsiTile =
      typeof params.showGsiTile === 'boolean' ? params.showGsiTile : true;

    if (this.imageryLayer) {
      this.imageryLayer.show = showGsiTile;
      this.imageryLayer.alpha = Math.min(opacity, 0.85);
    }

    if (scenario !== this.currentScenario) {
      this.currentScenario = scenario;
      void this.loadTileset(viewer, scenario).then(() => {
        this.applyStyle(opacity);
      });
      return;
    }

    this.applyStyle(opacity);
  }

  destroy(viewer: Cesium.Viewer): void {
    this.loadingToken++;
    if (this.tileset && !viewer.isDestroyed()) {
      viewer.scene.primitives.remove(this.tileset);
    }
    if (this.imageryLayer && !viewer.isDestroyed()) {
      viewer.imageryLayers.remove(this.imageryLayer, true);
    }
    this.tileset = null;
    this.imageryLayer = null;
  }

  private async loadTileset(
    viewer: Cesium.Viewer,
    scenario: FloodScenario
  ): Promise<void> {
    const token = ++this.loadingToken;
    const urlMap: Record<FloodScenario, string> = {
      jonan_l2: DATA_SOURCES.plateau.floodJonanL2,
      meguro_l2: DATA_SOURCES.plateau.floodMeguroTachiaiL2,
      meguro_l1: DATA_SOURCES.plateau.floodMeguroTachiaiL1,
      tamagawa_l2: DATA_SOURCES.plateau.floodTamagawaL2,
      koto_l2: DATA_SOURCES.plateau.floodKotoL2,
    };

    const nextTileset = await Cesium.Cesium3DTileset.fromUrl(urlMap[scenario], {
      maximumScreenSpaceError: 16,
    });

    if (token !== this.loadingToken || viewer.isDestroyed()) {
      nextTileset.destroy();
      return;
    }

    if (this.tileset) {
      viewer.scene.primitives.remove(this.tileset);
    }
    this.tileset = nextTileset;
    viewer.scene.primitives.add(this.tileset);
  }

  private applyStyle(opacity: number): void {
    if (!this.tileset) return;
    this.tileset.style = new Cesium.Cesium3DTileStyle({
      color: `color('#0ea5e9', ${opacity})`,
    });
  }
}
