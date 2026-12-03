import * as Cesium from 'cesium';
import { DATA_SOURCES } from '../../config/dataSources';
import type { DisasterLayer } from '../../core/types';

/**
 * 品川区 ヒヤリハット危険箇所レイヤー（令和元〜5年度 99地点）
 * 学校・地域団体から報告された見通し不良・狭あい道路・接触危険箇所を表示し、
 * 停電時・夜間避難や通学路の危険ポイント確認に活用できます。
 */
export class HiyariHattoLayer implements DisasterLayer {
  readonly id = 'shinagawa-hiyari-hatto';
  readonly name = '品川区 ヒヤリハット危険箇所（99地点）';
  readonly category = 'earthquake' as const;
  readonly description =
    '学校や地域団体が報告した見通し不良・狭い一方通行・接触危険箇所（品川区公式 令和元〜5年度）を表示。夜間避難や通学路の安全点検に活用できます。';
  readonly provenance = {
    dataReliability: 'verified' as const,
    sourceTitle: '品川区「ヒヤリハットマップ情報（令和元〜5年度）」（CC BY 4.0）',
    sourceUrl: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    dataNote:
      '品川区公式CSV（hiyari_hatto_r1〜r5.csv）を統合しています。クリックで報告団体と具体的な危険概要を確認できます。',
  };
  readonly attribution = '品川区「ヒヤリハットマップ情報」（CC BY 4.0）';
  readonly enabledDefault = false;

  readonly controls = [
    {
      type: 'select' as const,
      key: 'yearFilter',
      label: '報告年度',
      options: [
        { label: 'すべて（令和元〜5年度 99地点）', value: 'all' },
        { label: '令和5年度のみ', value: '令和5年度' },
        { label: '令和4年度のみ', value: '令和4年度' },
        { label: '令和3年度のみ', value: '令和3年度' },
      ],
      defaultValue: 'all',
    },
  ];

  readonly legend = [
    { label: 'ヒヤリハット危険箇所（見通し不良・狭あい・接触注意）', color: '#f59e0b' },
  ];

  private records: Array<{ entity: Cesium.Entity; year: string }> = [];

  async init(viewer: Cesium.Viewer): Promise<void> {
    const res = await fetch(DATA_SOURCES.localBoundaries.hiyariHattoGeoJson);
    if (!res.ok) {
      throw new Error(`ヒヤリハットデータの取得に失敗しました (HTTP ${res.status})`);
    }
    const geojson = (await res.json()) as {
      features?: Array<{
        geometry?: { type: string; coordinates: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    if (viewer.isDestroyed()) return;

    const color = Cesium.Color.fromCssColorString('#f59e0b');
    for (const f of geojson.features ?? []) {
      if (!f.geometry || f.geometry.type !== 'Point') continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = f.properties ?? {};
      const name = String(p['名称'] || 'ヒヤリハット地点');
      const year = String(p['_year'] || '');

      const entity = viewer.entities.add({
        name,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, 30),
        point: {
          pixelSize: 9.5,
          color,
          outlineColor: Cesium.Color.fromCssColorString('#78350f'),
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        properties: {
          区分: String(p['区分'] || ''),
          報告団体: String(p['報告団体'] || ''),
          発生時期: String(p['発生時期'] || ''),
          地点住所: String(p['地点住所'] || ''),
          交通状況: String(p['交通状況'] || ''),
          危険概要: String(p['危険概要'] || ''),
          出典: String(p['出典'] || ''),
          _isShelter: true,
          _lon: lon,
          _lat: lat,
        },
      });
      this.records.push({ entity, year });
    }
  }

  update(_viewer: Cesium.Viewer, params: Record<string, unknown>): void {
    const yearFilter = String(params.yearFilter || 'all');
    for (const r of this.records) {
      r.entity.show = yearFilter === 'all' || r.year === yearFilter;
    }
  }

  destroy(viewer: Cesium.Viewer): void {
    if (!viewer.isDestroyed()) {
      for (const r of this.records) {
        viewer.entities.remove(r.entity);
      }
    }
    this.records = [];
  }
}
