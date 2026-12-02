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
  private entityTownNames = new Map<Cesium.Entity, string>();
  private lastParams: Record<string, unknown> = {
    opacity: 0.85,
    showFill: true,
    showLabels: true,
  };
  private highlightedTown: string | null = null;

  setHighlight(viewer: Cesium.Viewer | null, townName: string | null): void {
    this.highlightedTown = townName;
    if (viewer && !viewer.isDestroyed()) {
      this.update(viewer, this.lastParams);
    }
  }

  async init(viewer: Cesium.Viewer): Promise<void> {
    const [ds, riskMap, schoolData] = await Promise.all([
      Cesium.GeoJsonDataSource.load(
        DATA_SOURCES.localBoundaries.chochomokuTopoJson,
        {
          stroke: Cesium.Color.fromCssColorString('#38bdf8'),
          fill: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.08),
          strokeWidth: 2,
          clampToGround: false,
        }
      ),
      fetch(DATA_SOURCES.localBoundaries.regionalRiskJson)
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({})) as Promise<
        Record<
          string,
          {
            groundType: string;
            totalRank: number;
            collapseRank: number;
            fireRank: number;
          }
        >
      >,
      fetch(DATA_SOURCES.localBoundaries.schoolDistrictsJson)
        .then((r) => (r.ok ? r.json() : { byTown: {} }))
        .catch(() => ({ byTown: {} })) as Promise<{
        byTown?: Record<string, { elementary: string[]; juniorHigh: string[] }>;
      }>,
    ]);
    const schoolByTown = schoolData.byTown ?? {};

    if (viewer.isDestroyed()) return;

    const kanjiMap: Record<string, string> = {
      一: '1',
      二: '2',
      三: '3',
      四: '4',
      五: '5',
      六: '6',
      七: '7',
      八: '8',
      九: '9',
    };
    const normalizeKey = (s: string) =>
      s
        .replace(/[０-９]/g, (c) =>
          String.fromCharCode(c.charCodeAt(0) - 0xfee0)
        )
        .replace(
          /([一二三四五六七八九])丁目/g,
          (_, k: string) => `${kanjiMap[k] ?? k}丁目`
        )
        .replace(/\s+/g, '')
        .trim();

    const districtByBase: Record<string, string> = {
      北品川: '品川地区',
      東品川: '品川地区',
      南品川: '品川地区',
      西品川: '品川地区',
      広町: '品川地区',
      大崎: '大崎地区',
      上大崎: '大崎地区',
      東五反田: '大崎地区',
      西五反田: '大崎地区',
      大井: '大井地区',
      東大井: '大井地区',
      南大井: '大井地区',
      西大井: '大井地区',
      勝島: '大井地区',
      荏原: '荏原地区',
      小山: '荏原地区',
      小山台: '荏原地区',
      戸越: '荏原地区',
      中延: '荏原地区',
      西中延: '荏原地区',
      東中延: '荏原地区',
      旗の台: '荏原地区',
      平塚: '荏原地区',
      豊町: '荏原地区',
      二葉: '荏原地区',
      八潮: '八潮地区',
      東八潮: '八潮地区',
    };

    const now = Cesium.JulianDate.now();
    const labels: Cesium.Entity[] = [];
    this.entityTownNames.clear();

    for (const entity of ds.entities.values) {
      const sName = String(entity.properties?.['S_NAME']?.getValue(now) || '');
      const jinko = entity.properties?.['JINKO']?.getValue(now);
      const setai = entity.properties?.['SETAI']?.getValue(now);
      const area = entity.properties?.['AREA']?.getValue(now);
      const xCode = Number(entity.properties?.['X_CODE']?.getValue(now));
      const yCode = Number(entity.properties?.['Y_CODE']?.getValue(now));

      const displayName = sName || '品川区 町丁目';
      entity.name = `品川区 ${displayName}`;
      if (sName) this.entityTownNames.set(entity, sName);

      const baseName = displayName.replace(/[一二三四五六七八九０-９0-9]+丁目$/, '');
      const districtName = districtByBase[baseName] ?? '品川区';
      const normalizedTownKey = normalizeKey(displayName);
      const risk = riskMap[normalizedTownKey];
      const schools = schoolByTown[normalizedTownKey];
      const density =
        typeof jinko === 'number' && typeof area === 'number' && area > 0
          ? `${Math.round(jinko / (area / 10000)).toLocaleString()}人/ha`
          : null;

      // クリック時のインスペクター表示用に日本語プロパティを整形
      entity.properties = new Cesium.PropertyBag({
        種別: '町丁目境界（令和2年国勢調査）',
        町丁目名: displayName,
        所属5大地区: districtName,
        人口:
          typeof jinko === 'number' ? `${jinko.toLocaleString()}人` : '情報なし',
        世帯数:
          typeof setai === 'number' ? `${setai.toLocaleString()}世帯` : '情報なし',
        面積:
          typeof area === 'number'
            ? `${(area / 10000).toFixed(2)} ha${density ? `（密度 ${density}）` : ''}`
            : '情報なし',
        ...(risk
          ? {
              地域危険度: `総合ランク ${risk.totalRank}/5（倒壊 ${risk.collapseRank}・火災 ${risk.fireRank} / ${risk.groundType}）`,
            }
          : {}),
        ...(schools?.elementary?.length
          ? { 指定小学校: schools.elementary.join(' / ') }
          : {}),
        ...(schools?.juniorHigh?.length
          ? { 指定中学校: schools.juniorHigh.join(' / ') }
          : {}),
        ...(!Number.isNaN(xCode) && !Number.isNaN(yCode)
          ? { _isShelter: true, _lon: xCode, _lat: yCode }
          : {}),
      });

      if (entity.polygon) {
        entity.polygon.height = new Cesium.ConstantProperty(1.5);
        entity.polygon.outline = new Cesium.ConstantProperty(true);
        entity.polygon.outlineWidth = new Cesium.ConstantProperty(2);
      }

      if (sName && !Number.isNaN(xCode) && !Number.isNaN(yCode)) {
        const popLabel =
          typeof jinko === 'number' ? `\n(${jinko.toLocaleString()}人)` : '';
        const labelEntity = viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(xCode, yCode, 18),
          label: {
            text: `${sName}${popLabel}`,
            font: '600 11px "BIZ UDPGothic", "Hiragino Sans", sans-serif',
            fillColor: Cesium.Color.fromCssColorString('#ffffff'),
            outlineColor: Cesium.Color.fromCssColorString('#00118f'),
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

  update(viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    this.lastParams = { ...params };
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
      const highlightColor = Cesium.Color.fromCssColorString('#0017c1');

      for (const entity of this.dataSource.entities.values) {
        const tName = this.entityTownNames.get(entity);
        const isSelected =
          this.highlightedTown !== null && tName === this.highlightedTown;

        if (entity.polygon) {
          entity.polygon.material = new Cesium.ColorMaterialProperty(
            isSelected ? highlightColor.withAlpha(0.45) : fillColor
          );
          entity.polygon.outlineColor = new Cesium.ConstantProperty(
            isSelected ? highlightColor : strokeColor
          );
        }
        if (entity.polyline) {
          entity.polyline.material = new Cesium.ColorMaterialProperty(
            isSelected ? highlightColor : strokeColor
          );
        }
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
