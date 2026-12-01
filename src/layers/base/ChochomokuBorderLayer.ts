import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

/**
 * 品川区 町丁目ごとの境界レイヤー（全131町丁目）
 * 令和2年国勢調査 町丁・字等別境界データ（e-Stat / ROIS-DS Geoshapeリポジトリ）
 * ポリゴンクリックで町丁目名・人口・世帯数・面積を確認可能
 */
export class ChochomokuBorderLayer implements DisasterLayer {
  readonly id = 'shinagawa-chochomoku-border';
  readonly name = '品川区 町丁目境界（全131町丁目）';
  readonly category = 'base' as const;
  readonly description =
    '品川区の全131町丁目の境界線を表示します。区域をクリックすると町丁目名・人口・世帯数・面積を確認できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle:
      '政府統計の総合窓口(e-Stat) 令和2年国勢調査小地域境界 / Geoshapeリポジトリ',
    sourceUrl: 'https://geoshape.ex.nii.ac.jp/ka/resource/13109.html',
    dataNote:
      '品川区（13109）の公式国勢調査町丁・字等別境界TopoJSONデータ（CC BY 4.0）を使用しています。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '境界線・塗りの不透明度',
      min: 0.15,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.85,
    },
    {
      type: 'toggle' as const,
      key: 'showFill',
      label: '区域の淡色塗りつぶしを表示',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '町丁目名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '町丁目境界ライン（シアン）', color: '#38bdf8' },
  ];

  private dataSource: Cesium.GeoJsonDataSource | null = null;
  private labelEntities: Cesium.Entity[] = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const ds = await Cesium.GeoJsonDataSource.load(
      DATA_SOURCES.localBoundaries.chochomokuTopoJson,
      {
        stroke: Cesium.Color.fromCssColorString('#38bdf8'),
        fill: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.08),
        strokeWidth: 2,
        clampToGround: false,
      }
    );

    if (viewer.isDestroyed()) return;

    const now = Cesium.JulianDate.now();
    const labels: Cesium.Entity[] = [];

    for (const entity of ds.entities.values) {
      const sName = String(entity.properties?.['S_NAME']?.getValue(now) || '');
      const jinko = entity.properties?.['JINKO']?.getValue(now);
      const setai = entity.properties?.['SETAI']?.getValue(now);
      const area = entity.properties?.['AREA']?.getValue(now);
      const xCode = Number(entity.properties?.['X_CODE']?.getValue(now));
      const yCode = Number(entity.properties?.['Y_CODE']?.getValue(now));

      const displayName = sName || '品川区 町丁目';
      entity.name = `品川区 ${displayName}`;

      // クリック時のインスペクター表示用に日本語プロパティを整形
      entity.properties = new Cesium.PropertyBag({
        種別: '町丁目境界（国勢調査小地域）',
        町丁目名: displayName,
        人口:
          typeof jinko === 'number' ? `${jinko.toLocaleString()}人` : '情報なし',
        世帯数:
          typeof setai === 'number' ? `${setai.toLocaleString()}世帯` : '情報なし',
        面積:
          typeof area === 'number'
            ? `${(area / 10000).toFixed(2)} ha`
            : '情報なし',
      });

      if (entity.polygon) {
        entity.polygon.height = new Cesium.ConstantProperty(1.5);
        entity.polygon.outline = new Cesium.ConstantProperty(true);
        entity.polygon.outlineWidth = new Cesium.ConstantProperty(2);
      }

      if (sName && !Number.isNaN(xCode) && !Number.isNaN(yCode)) {
        const labelEntity = viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(xCode, yCode, 18),
          label: {
            text: sName,
            font: '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
            fillColor: Cesium.Color.fromCssColorString('#e0f2fe'),
            outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
            outlineWidth: 3,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
              0,
              3200
            ),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
        labels.push(labelEntity);
      }
    }

    this.dataSource = ds;
    this.labelEntities = labels;
    await viewer.dataSources.add(ds);
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.85;
    const showFill =
      typeof params.showFill === 'boolean' ? params.showFill : true;
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;

    if (this.dataSource) {
      const strokeColor = Cesium.Color.fromCssColorString('#38bdf8').withAlpha(
        opacity
      );
      const fillColor = Cesium.Color.fromCssColorString('#38bdf8').withAlpha(
        showFill ? opacity * 0.12 : 0.001
      );

      for (const entity of this.dataSource.entities.values) {
        if (entity.polygon) {
          entity.polygon.material = new Cesium.ColorMaterialProperty(fillColor);
          entity.polygon.outlineColor = new Cesium.ConstantProperty(strokeColor);
        }
        if (entity.polyline) {
          entity.polyline.material = new Cesium.ColorMaterialProperty(
            strokeColor
          );
        }
      }
    }

    for (const labelEntity of this.labelEntities) {
      labelEntity.show = showLabels;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      if (this.dataSource) {
        viewer.dataSources.remove(this.dataSource, true);
      }
      for (const labelEntity of this.labelEntities) {
        viewer.entities.remove(labelEntity);
      }
    }
    this.dataSource = null;
    this.labelEntities = [];
  }
}
