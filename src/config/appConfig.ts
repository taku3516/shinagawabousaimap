import type { BaseMapOption, CameraPreset, CategoryMeta } from '../core/types';
import { DATA_SOURCES } from './dataSources';

export const APP_META = {
  title: '品川区 3D防災マップ',
  subtitle: 'Shinagawa 3D Hazard & Disaster Platform',
  municipalityCode: '13109',
};

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
  enabledLayerIds: string[];
  paramOverrides?: Record<string, Record<string, unknown>>;
}

/**
 * 災害シナリオ別のワンタップおすすめレイヤー構成
 */
export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'flood',
    label: '水害・台風',
    description: '洪水浸水＋河川ライブカメラ＋継続時間＋3D建物（洪水色分け）＋避難所',
    enabledLayerIds: [
      'flood-3d',
      'water-live-cameras',
      'flood-duration',
      'shinagawa-shelters',
      'plateau-buildings',
      'shinagawa-border',
    ],
    paramOverrides: {
      'plateau-buildings': { colorMode: 'flood_risk' },
    },
  },
  {
    id: 'earthquake',
    label: '直下地震',
    description: '想定震度＋液状化＋地域危険度＋緊急輸送道路＋避難所',
    enabledLayerIds: [
      'seismic-intensity',
      'liquefaction-risk',
      'fire-spread-risk',
      'emergency-route',
      'shinagawa-shelters',
      'shinagawa-border',
    ],
  },
  {
    id: 'hightide',
    label: '高潮・湾岸',
    description: '高潮浸水＋水門ライブカメラ＋3D建物（高潮色分け）＋避難所',
    enabledLayerIds: [
      'hightide-3d',
      'water-live-cameras',
      'shinagawa-shelters',
      'plateau-buildings',
      'shinagawa-border',
    ],
    paramOverrides: {
      'plateau-buildings': { colorMode: 'hightide_risk' },
    },
  },
  {
    id: 'accessibility',
    label: '要配慮者・高齢者',
    description: '二次避難所（福祉）＋バリアフリートイレ＋医療救護所＋避難所',
    enabledLayerIds: [
      'secondary-shelters',
      'barrier-free-toilets',
      'medical-aid-stations',
      'shinagawa-shelters',
      'shinagawa-border',
    ],
    paramOverrides: {
      'barrier-free-toilets': { filter: 'all', showLabels: true },
    },
  },
  {
    id: 'childcare',
    label: '子育て世帯',
    description: '児童センター・幼稚園＋おむつ交換台トイレ＋医療救護所＋避難所',
    enabledLayerIds: [
      'childcare-facilities',
      'barrier-free-toilets',
      'medical-aid-stations',
      'shinagawa-shelters',
      'shinagawa-border',
    ],
    paramOverrides: {
      'barrier-free-toilets': { filter: 'diaper', showLabels: false },
    },
  },
  {
    id: 'pet',
    label: 'ペット同行避難',
    description: '区民避難所（同行避難対応）＋公園・防災広場＋給水ステーション',
    enabledLayerIds: [
      'shinagawa-shelters',
      'shinagawa-parks',
      'water-stations',
      'shinagawa-border',
    ],
  },
];

/**
 * カテゴリメタ情報（UIのタブ・バッジ表示順序を定義）
 */
export const CATEGORY_META: CategoryMeta[] = [
  {
    id: 'water',
    label: '水害（洪水・高潮）',
    shortLabel: '水害',
    accentColor: '#38bdf8',
    description: '河川洪水・高潮の3D浸水想定および水位シミュレーション',
  },
  {
    id: 'earthquake',
    label: '地震・緊急輸送',
    shortLabel: '地震',
    accentColor: '#f97316',
    description: '緊急輸送道路ネットワーク・地震時地域危険度目安エリア',
  },
  {
    id: 'landslide',
    label: '土砂災害',
    shortLabel: '土砂',
    accentColor: '#eab308',
    description: '急傾斜地崩壊・土石流・地すべり警戒区域',
  },
  {
    id: 'facility',
    label: '避難所・防災拠点',
    shortLabel: '避難所',
    accentColor: '#22c55e',
    description: '品川区の指定避難所・広域避難場所（131施設）',
  },
  {
    id: 'base',
    label: '都市モデル・境界',
    shortLabel: '都市',
    accentColor: '#a78bfa',
    description: 'PLATEAU 3D建築物モデルおよび品川区行政界',
  },
];

/**
 * 品川区の主要視点プリセット
 */
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: '品川区 全景',
    description: '品川区全体（内陸台地〜東京湾臨海部）を俯瞰',
    longitude: 139.734,
    latitude: 35.576,
    height: 4600,
    headingDeg: 0,
    pitchDeg: -42,
  },
  {
    id: 'oimachi',
    label: '大井町・区役所周辺',
    description: '品川区役所・大井町駅周辺の市街地と立会川流域',
    longitude: 139.731,
    latitude: 35.596,
    height: 1150,
    headingDeg: 10,
    pitchDeg: -38,
  },
  {
    id: 'osaki-meguro',
    label: '大崎・目黒川流域',
    description: '目黒川沿いの低地および大崎・五反田エリア',
    longitude: 139.728,
    latitude: 35.609,
    height: 1050,
    headingDeg: -12,
    pitchDeg: -36,
  },
  {
    id: 'tennozu-bay',
    label: '天王洲・臨海部',
    description: '高潮リスクが高い東品川・天王洲アイル・運河周辺',
    longitude: 139.754,
    latitude: 35.608,
    height: 1100,
    headingDeg: -20,
    pitchDeg: -35,
  },
  {
    id: 'musashikoyama',
    label: '荏原・武蔵小山',
    description: '木造住宅密集エリアを含む荏原・小山地区',
    longitude: 139.706,
    latitude: 35.607,
    height: 1150,
    headingDeg: 15,
    pitchDeg: -38,
  },
  {
    id: 'yashio',
    label: '八潮・勝島エリア',
    description: '大井競馬場・しながわ区民公園・八潮パークタウン周辺',
    longitude: 139.751,
    latitude: 35.587,
    height: 1250,
    headingDeg: -10,
    pitchDeg: -36,
  },
];

/**
 * ベースマップ定義（APIキー不要の国土地理院タイル）
 */
export const BASE_MAP_OPTIONS: BaseMapOption[] = [
  {
    id: 'gsi-pale',
    label: '地理院 淡色地図',
    url: DATA_SOURCES.gsiBaseMaps.pale,
    credit: '地理院タイル（淡色地図）',
    minimumLevel: 5,
    maximumLevel: 18,
  },
  {
    id: 'gsi-photo',
    label: '航空写真（オルソ）',
    url: DATA_SOURCES.gsiBaseMaps.seamlessphoto,
    credit: '地理院タイル（全国最新写真）',
    minimumLevel: 2,
    maximumLevel: 18,
  },
  {
    id: 'gsi-std',
    label: '地理院 標準地図',
    url: DATA_SOURCES.gsiBaseMaps.std,
    credit: '地理院タイル（標準地図）',
    minimumLevel: 2,
    maximumLevel: 18,
  },
];

/**
 * 公式参照リンク（依頼記載の品川区・東京都公式ポータル）
 */
export const SHINAGAWA_HAZARD_MAP_URL =
  'https://www.city.shinagawa.tokyo.jp/bosai/bosai/1009491/1003346/1003349.html';

export const OFFICIAL_REFERENCES = [
  {
    title: '品川区防災マップ',
    url: 'https://bosai.city.shinagawa.tokyo.jp/hinan/bousai_map.html',
    note: '避難所・防災施設・災害リスクの公式Webマップ',
  },
  {
    title: '品川区水害ハザードマップ（浸水・高潮）',
    url: SHINAGAWA_HAZARD_MAP_URL,
    note: '河川洪水・内水氾濫・高潮浸水想定の詳細情報',
  },
  {
    title: '東京都住まいとハザードマップ（品川区）',
    url: 'https://www.juutakuseisaku.metro.tokyo.lg.jp/tokyosumaito/hazardmap/sinagawa',
    note: '東京都住宅政策本部による地域別ハザード情報',
  },
  {
    title: '品川区防災ポータル',
    url: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
    note: '品川区の防災計画・備蓄・避難行動ガイド',
  },
  {
    title: '東京都建設局 東京の液状化予測図',
    url: 'https://www.kensetsu.metro.tokyo.lg.jp/jigyo/chigaku/kensetsu_chigaku_00004.html',
    note: '東京都内の液状化発生予測エリア・地質調査情報',
  },
  {
    title: '東京都都市整備局 地震に関する地域危険度測定調査',
    url: 'https://www.toshiseibi.metro.tokyo.lg.jp/bosai/chousa_6/',
    note: '町丁目別の建物倒壊・火災延焼・総合危険度ランク',
  },
  {
    title: '国土交通省 Project PLATEAU（品川区 3D都市モデル）',
    url: 'https://www.mlit.go.jp/plateau/',
    note: '3D建築物・洪水3D・高潮3D・避難施設オープンデータ（CC BY 4.0）',
  },
  {
    title: '東京都オープンデータカタログ（品川区・東京都水道局）',
    url: 'https://catalog.data.metro.tokyo.lg.jp/organization/t131091',
    note: '避難所詳細・水防用土のう置場・一時滞在施設・給水拠点一覧（CC BY 4.0）',
  },
  {
    title: '国土地理院 ハザードマップポータルサイト',
    url: 'https://disaportal.gsi.go.jp/hazardmap/copyright/opendata.html',
    note: '重ねるハザードマップ オープンデータタイル',
  },
];
