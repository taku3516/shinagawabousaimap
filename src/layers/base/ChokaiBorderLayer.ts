import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer, LayerProvenance } from '../../core/types';

/** 町会・自治会ごとの視認性を高めるパステルカラーパレット */
const CHOKAI_PALETTE = [
  '#f472b6',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#2dd4bf',
  '#60a5fa',
  '#c084fc',
  '#f87171',
];

function computePolygonCenter(
  ring: number[][]
): { lon: number; lat: number } | null {
  if (ring.length === 0) return null;
  let sumLon = 0;
  let sumLat = 0;
  for (const pt of ring) {
    sumLon += pt[0];
    sumLat += pt[1];
  }
  return {
    lon: sumLon / ring.length,
    lat: sumLat / ring.length,
  };
}

/**
 * 品川区 町会・自治会ごとの境界レイヤー（全203区域）
 * アップロードされた「品川区_町会・自治会区域.kml」の実データを使用
 */
export class ChokaiBorderLayer implements DisasterLayer {
  readonly id = 'shinagawa-chokai-border';
  readonly name = '品川区 町会・自治会区域（全203区域）';
  readonly category = 'base' as const;
  readonly description =
    '品川区内の全203町会・自治会の区域境界を色分け表示します。区域をクリックすると町会・自治会名を確認できます。';

  readonly provenance: LayerProvenance = {
    dataReliability: 'verified',
    sourceTitle: '品川区 町会・自治会区域オープンデータ（KML由来）',
    sourceUrl: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
    dataNote:
      'ご提供いただいた「品川区_町会・自治会区域.kml」の実体データ（全203町会・自治会）をGeoJSON形式で組み込んでいます。',
  };

  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'slider' as const,
      key: 'opacity',
      label: '区域の不透明度',
      min: 0.1,
      max: 0.85,
      step: 0.05,
      defaultValue: 0.35,
    },
    {
      type: 'toggle' as const,
      key: 'colorByGroup',
      label: '町会ごとに色分け表示',
      defaultValue: true,
    },
    {
      type: 'toggle' as const,
      key: 'showLabels',
      label: '町会・自治会名ラベルを表示',
      defaultValue: true,
    },
  ];

  readonly legend = [
    { label: '町会・自治会 区域ポリゴン（色分け）', color: '#f472b6' },
    { label: '町会・自治会 境界ライン', color: '#fde047' },
  ];

  private polygonItems: Array<{
    entity: Cesium.Entity;
    name: string;
    paletteColor: Cesium.Color;
  }> = [];
  private labelEntities: Cesium.Entity[] = [];
  private lastParams: Record<string, unknown> = {
    opacity: 0.35,
    colorByGroup: true,
    showLabels: true,
  };
  private highlightedName: string | null = null;

  /**
   * 選択中の町会ポリゴンを地図上で強調ハイライトする
   */
  setHighlight(viewer: Cesium.Viewer | null, name: string | null): void {
    this.highlightedName = name;
    if (viewer && !viewer.isDestroyed()) {
      this.update(viewer, this.lastParams);
    }
  }

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.chokaiGeoJson);
    if (!res.ok) {
      throw new Error(
        `町会・自治会区域データの取得に失敗しました (HTTP ${res.status})`
      );
    }

    const geojson = (await res.json()) as {
      features?: Array<{
        properties?: {
          名称?: string;
          地域区分?: string;
          対象区域?: string;
          地域危険度?: string;
          液状化リスク?: string;
          想定震度_都心南部?: string;
          最寄り避難所?: string;
          町会の紹介?: string;
          公式ページ?: string;
          _lon?: number;
          _lat?: number;
        };
        geometry?:
          | { type: 'Polygon'; coordinates: number[][][] }
          | { type: 'MultiPolygon'; coordinates: number[][][][] };
      }>;
    };

    if (viewer.isDestroyed()) return;

    const features = geojson.features ?? [];
    const items: Array<{
      entity: Cesium.Entity;
      name: string;
      paletteColor: Cesium.Color;
    }> = [];
    const labels: Cesium.Entity[] = [];

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      if (!f.geometry) continue;

      const props = f.properties ?? {};
      const name = props.名称 || `町会・自治会 #${i + 1}`;
      const paletteCss = CHOKAI_PALETTE[i % CHOKAI_PALETTE.length];
      const paletteColor = Cesium.Color.fromCssColorString(paletteCss);

      const polygons: number[][][][] =
        f.geometry.type === 'Polygon'
          ? [f.geometry.coordinates]
          : f.geometry.coordinates;

      let labelCenter: { lon: number; lat: number } | null = null;

      for (const poly of polygons) {
        const outer = poly[0];
        if (!outer || outer.length < 3) continue;

        if (!labelCenter) {
          labelCenter = computePolygonCenter(outer);
        }

        const flatOuter: number[] = [];
        for (const pt of outer) {
          flatOuter.push(pt[0], pt[1]);
        }

        const holes: Cesium.PolygonHierarchy[] = [];
        for (let h = 1; h < poly.length; h++) {
          const inner = poly[h];
          if (!inner || inner.length < 3) continue;
          const flatInner: number[] = [];
          for (const pt of inner) {
            flatInner.push(pt[0], pt[1]);
          }
          holes.push(
            new Cesium.PolygonHierarchy(
              Cesium.Cartesian3.fromDegreesArray(flatInner)
            )
          );
        }

        const hierarchy = new Cesium.PolygonHierarchy(
          Cesium.Cartesian3.fromDegreesArray(flatOuter),
          holes
        );

        const entity = viewer.entities.add({
          name,
          polygon: {
            hierarchy,
            height: 0.8,
            material: paletteColor.withAlpha(0.35),
            outline: false,
          },
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(
              flatOuter.reduce<number[]>((acc, val, idx) => {
                acc.push(val);
                if (idx % 2 === 1) acc.push(2.0);
                return acc;
              }, [])
            ),
            width: 2.2,
            material: Cesium.Color.fromCssColorString('#fde047').withAlpha(0.85),
          },
          properties: {
            種別: '町会・自治会区域',
            町会・自治会名: name,
            ...(props.地域区分 ? { 地域区分: props.地域区分 } : {}),
            ...(props.対象区域 ? { 対象区域: props.対象区域 } : {}),
            ...(props.地域危険度 ? { 地域危険度: props.地域危険度 } : {}),
            ...(props.液状化リスク ? { 液状化リスク: props.液状化リスク } : {}),
            ...(props.想定震度_都心南部
              ? { '想定震度（都心南部）': props.想定震度_都心南部 }
              : {}),
            ...(props.最寄り避難所 ? { 最寄り避難所: props.最寄り避難所 } : {}),
            ...(props.町会の紹介 ? { 町会の紹介: props.町会の紹介 } : {}),
            ...(props.公式ページ ? { 公式ページ: props.公式ページ } : {}),
            ...(typeof props._lon === 'number' && typeof props._lat === 'number'
              ? { _isShelter: true, _lon: props._lon, _lat: props._lat }
              : {}),
          },
        });

        items.push({ entity, name, paletteColor });
      }

      if (labelCenter) {
        const labelEntity = viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(
            labelCenter.lon,
            labelCenter.lat,
            24
          ),
          label: {
            text: name,
            font: '600 11px "Hiragino Sans", "Yu Gothic", sans-serif',
            fillColor: Cesium.Color.fromCssColorString('#fef9c3'),
            outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
            outlineWidth: 3,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
              0,
              2600
            ),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
        labels.push(labelEntity);
      }
    }

    this.polygonItems = items;
    this.labelEntities = labels;
  }

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    this.lastParams = { ...params };
    const opacity = typeof params.opacity === 'number' ? params.opacity : 0.35;
    const colorByGroup =
      typeof params.colorByGroup === 'boolean' ? params.colorByGroup : true;
    const showLabels =
      typeof params.showLabels === 'boolean' ? params.showLabels : true;

    const uniformFill = Cesium.Color.fromCssColorString('#fde047').withAlpha(
      opacity * 0.45
    );
    const borderColor = Cesium.Color.fromCssColorString('#fde047').withAlpha(
      Math.min(1, opacity + 0.5)
    );
    const highlightColor = Cesium.Color.fromCssColorString('#0017c1');

    for (const item of this.polygonItems) {
      const isSelected =
        this.highlightedName !== null && item.name === this.highlightedName;
      if (item.entity.polygon) {
        item.entity.polygon.material = new Cesium.ColorMaterialProperty(
          isSelected
            ? highlightColor.withAlpha(Math.max(opacity + 0.25, 0.52))
            : colorByGroup
            ? item.paletteColor.withAlpha(opacity)
            : uniformFill
        );
      }
      if (item.entity.polyline) {
        item.entity.polyline.width = new Cesium.ConstantProperty(
          isSelected ? 5.0 : 2.2
        );
        item.entity.polyline.material = new Cesium.ColorMaterialProperty(
          isSelected
            ? highlightColor
            : colorByGroup
            ? item.paletteColor.withAlpha(Math.min(1, opacity + 0.55))
            : borderColor
        );
      }
    }

    for (const labelEntity of this.labelEntities) {
      labelEntity.show = showLabels;
    }

    if (!viewer.isDestroyed()) {
      viewer.scene.requestRender();
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const item of this.polygonItems) {
        viewer.entities.remove(item.entity);
      }
      for (const labelEntity of this.labelEntities) {
        viewer.entities.remove(labelEntity);
      }
    }
    this.polygonItems = [];
    this.labelEntities = [];
  }
}
