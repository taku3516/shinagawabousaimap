import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

type InfraKey =
  | 'bridge'
  | 'waterBody'
  | 'roadLod3'
  | 'furniture'
  | 'usecaseDx';

/**
 * PLATEAU 2025年度版 品川区 3D都市インフラ＆防災DXユースケースモデル
 * - 橋梁モデル (LOD2)
 * - 水部モデル (LOD1)
 * - 交通（道路）モデル (LOD3)
 * - 都市設備モデル (LOD3)
 * - 防災エリアマネジメントDX v2.0（住宅ホテルタワー / オフィスタワー / 広場棟）
 * 各モデルはチェックを入れたタイミングで遅延ロードされます。
 */
export class PlateauInfra3DLayer implements DisasterLayer {
  readonly id = 'plateau-infra-3d';
  readonly name = 'PLATEAU 3Dインフラ・防災DXモデル';
  readonly category = 'base' as const;
  readonly description =
    'PLATEAU 2025年度版の橋梁（LOD2）・水部（LOD1）・道路（LOD3）・都市設備（LOD3）・防災エリアマネジメントDX v2.0（3棟）の3D Tilesを個別に重ねて表示できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '国土交通省 Project PLATEAU（2025年度版 品川区 橋梁・水部・道路・都市設備・防災DX）',
    sourceUrl: 'https://www.geospatial.jp/ckan/dataset/plateau-13109-shinagawa-ku-2025',
    dataNote:
      'G空間情報センター掲載の品川区2025年度版3D Tilesを公式CDNから直接ストリーミング読込しています（CC BY 4.0）。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'toggle' as const,
      key: 'bridge',
      label: '橋梁モデル（LOD2）',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'waterBody',
      label: '水部モデル（河川・運河 LOD1）',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'roadLod3',
      label: '交通（道路）モデル（LOD3）',
      defaultValue: false,
    },
    {
      type: 'toggle' as const,
      key: 'furniture',
      label: '都市設備モデル（LOD3）',
      defaultValue: false,
    },
    {
      type: 'toggle' as const,
      key: 'usecaseDx',
      label: '防災エリアマネジメントDX v2.0（3棟）',
      defaultValue: false,
    },
  ];

  readonly legend = [
    { label: '橋梁モデル（LOD2）', color: '#f59e0b' },
    { label: '水部モデル（LOD1）', color: '#0284c7' },
    { label: '道路・都市設備・防災DX 3Dモデル', color: '#a78bfa' },
  ];

  private tilesets = new Map<InfraKey, Cesium.Cesium3DTileset[]>();
  private loadingKeys = new Set<InfraKey>();
  private destroyed = false;

  async init(viewer: Cesium.Viewer): Promise<void> {
    this.destroyed = false;
    await Promise.all([
      this.ensureLoaded(viewer, 'bridge', true),
      this.ensureLoaded(viewer, 'waterBody', true),
    ]);
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const keys: InfraKey[] = [
      'bridge',
      'waterBody',
      'roadLod3',
      'furniture',
      'usecaseDx',
    ];
    for (const key of keys) {
      const wantShow = Boolean(params[key]);
      const loaded = this.tilesets.get(key);
      if (loaded) {
        for (const ts of loaded) ts.show = wantShow;
      } else if (wantShow) {
        void this.ensureLoaded(viewer, key, true);
      }
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    this.destroyed = true;
    this.loadingKeys.clear();
    if (!viewer.isDestroyed()) {
      for (const list of this.tilesets.values()) {
        for (const ts of list) {
          viewer.scene.primitives.remove(ts);
        }
      }
    }
    this.tilesets.clear();
  }

  private async ensureLoaded(
    viewer: Cesium.Viewer,
    key: InfraKey,
    visible: boolean
  ): Promise<void> {
    if (this.tilesets.has(key) || this.loadingKeys.has(key) || this.destroyed) {
      return;
    }
    this.loadingKeys.add(key);

    const urlsMap: Record<InfraKey, string[]> = {
      bridge: [DATA_SOURCES.plateau.bridgeLod2],
      waterBody: [DATA_SOURCES.plateau.waterBodyLod1],
      roadLod3: [DATA_SOURCES.plateau.roadLod3],
      furniture: [DATA_SOURCES.plateau.furnitureLod3],
      usecaseDx: [
        DATA_SOURCES.plateau.usecaseHotelTower,
        DATA_SOURCES.plateau.usecaseOfficeTower,
        DATA_SOURCES.plateau.usecasePlazaBuilding,
      ],
    };

    try {
      const loaded: Cesium.Cesium3DTileset[] = [];
      for (const url of urlsMap[key]) {
        const ts = await Cesium.Cesium3DTileset.fromUrl(url, {
          maximumScreenSpaceError: 16,
        });
        if (this.destroyed || viewer.isDestroyed()) {
          ts.destroy();
          continue;
        }
        ts.show = visible;
        viewer.scene.primitives.add(ts);
        loaded.push(ts);
      }
      if (!this.destroyed && !viewer.isDestroyed()) {
        this.tilesets.set(key, loaded);
        viewer.scene.requestRender();
      }
    } finally {
      this.loadingKeys.delete(key);
    }
  }
}
