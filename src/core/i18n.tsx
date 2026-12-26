import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AppLocale = 'ja' | 'ja-easy' | 'en' | 'zh' | 'ko';

export interface LocaleOption {
  code: AppLocale;
  label: string;
  shortLabel: string;
  htmlLang: string;
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  { code: 'ja', label: '日本語', shortLabel: '日本語', htmlLang: 'ja' },
  { code: 'ja-easy', label: 'やさしい日本語', shortLabel: 'やさしい', htmlLang: 'ja' },
  { code: 'en', label: 'English', shortLabel: 'EN', htmlLang: 'en' },
  { code: 'zh', label: '中文', shortLabel: '中文', htmlLang: 'zh-CN' },
  { code: 'ko', label: '한국어', shortLabel: '한국어', htmlLang: 'ko' },
];

const LOCALE_STORAGE_KEY = 'shinagawa-bousai-locale-v1';
const RUBY_STORAGE_KEY = 'shinagawa-bousai-ruby-v1';

/**
 * 防災・品川区地名・行政用語のユニバーサル・ルビ辞書（長い語句を優先マッチ）
 * 一般財団法人ルビ財団が推進する「すべての人に読める情報」の考え方に準拠し、
 * 子ども・高齢者・日本語学習者にも読みやすいふりがなをHTML <ruby>タグで付与します。
 */
const RUBY_DICTIONARY: ReadonlyArray<readonly [string, string]> = [
  ['洪水浸水想定区域', 'こうずいしんすいそうていくいき'],
  ['高潮浸水想定区域', 'たかしおしんすいそうていくいき'],
  ['土砂災害警戒区域', 'どしゃさいがいけいかいくいき'],
  ['災害時給水ステーション', 'さいがいじきゅうすいすてーしょん'],
  ['行政防災無線固定系', 'ぎょうせいぼうさいむせんこていけい'],
  ['防災行政無線スピーカー', 'ぼうさいぎょうせいむせんすぴーかー'],
  ['防災行政無線', 'ぼうさいぎょうせいむせん'],
  ['緊急輸送道路', 'きんきゅうゆそうどうろ'],
  ['徒歩帰宅支援対象道路', 'とほきたくしえんたいしょうどうろ'],
  ['帰宅支援ステーション', 'きたくしえんすてーしょん'],
  ['広域避難場所', 'こういきひなんばしょ'],
  ['一時滞在施設', 'いちじたいざいしせつ'],
  ['一時集合場所', 'いちじしゅうごうばしょ'],
  ['地区内残留地区', 'ちくないざんりゅうちく'],
  ['災害拠点病院', 'さいがいきょてんびょういん'],
  ['水防用土のう置場', 'すいぼうようどのうおきば'],
  ['浸水継続時間', 'しんすいけいぞくじかん'],
  ['指定道路現況図', 'していどうろげんきょうず'],
  ['首都直下地震', 'しゅとちょっかじしん'],
  ['感震ブレーカー', 'かんしんぶれーかー'],
  ['家具転倒防止', 'かぐてんとうぼうし'],
  ['街頭消火器', 'がいとうしょうかき'],
  ['応急給水槽', 'おうきゅうきゅうすいそう'],
  ['二次避難所', 'にじひなんじょ'],
  ['福祉避難所', 'ふくしひなんじょ'],
  ['医療救護所', 'いりょうきゅうごしょ'],
  ['帰宅困難者', 'きたくこんなんしゃ'],
  ['地域危険度', 'ちいききけんど'],
  ['不燃化特区', 'ふねんかとっく'],
  ['要調査箇所', 'ようちょうさかしょ'],
  ['り災証明書', 'りさいしょうめいしょ'],
  ['総合防災カルテ', 'そうごうぼうさいかるて'],
  ['在宅避難', 'ざいたくひなん'],
  ['垂直避難', 'すいちょくひなん'],
  ['立退き避難', 'たちのきひなん'],
  ['同行避難', 'どうこうひなん'],
  ['要配慮者', 'ようはいりょしゃ'],
  ['警戒レベル', 'けいかいれべる'],
  ['発令基準', 'はつれいきじゅん'],
  ['避難道路', 'ひなんどうろ'],
  ['避難所', 'ひなんじょ'],
  ['避難', 'ひなん'],
  ['液状化', 'えきじょうか'],
  ['想定震度', 'そうていしんど'],
  ['震度', 'しんど'],
  ['洪水', 'こうずい'],
  ['高潮', 'たかしお'],
  ['浸水', 'しんすい'],
  ['土砂災害', 'どしゃさいがい'],
  ['災害想定', 'さいがいそうてい'],
  ['境界図', 'きょうかいず'],
  ['行政界', 'ぎょうせいかい'],
  ['建築物', 'けんちくぶつ'],
  ['都市計画', 'としけいかく'],
  ['防火水槽', 'ぼうかすいそう'],
  ['消火栓', 'しょうかせん'],
  ['消火器', 'しょうかき'],
  ['消防出張所', 'しょうぼうしゅっちょうじょ'],
  ['消防署', 'しょうぼうしょ'],
  ['警察署', 'けいさつしょ'],
  ['交番', 'こうばん'],
  ['止水板', 'しすいばん'],
  ['見舞金', 'みまいきん'],
  ['補助金', 'ほじょきん'],
  ['助成金', 'じょせいきん'],
  ['支援制度', 'しえんせいど'],
  ['耐震改修', 'たいしんかいしゅう'],
  ['耐震診断', 'たいしんしんだん'],
  ['携帯トイレ', 'けいたいといれ'],
  ['飲料水', 'いんりょうすい'],
  ['備蓄', 'びちく'],
  ['海抜標高', 'かいばつひょうこう'],
  ['標高', 'ひょうこう'],
  ['海抜', 'かいばつ'],
  ['停電', 'ていでん'],
  ['断水', 'だんすい'],
  ['火災', 'かさい'],
  ['倒壊', 'とうかい'],
  ['地震', 'じしん'],
  ['水害', 'すいがい'],
  ['台風', 'たいふう'],
  ['豪雨', 'ごうう'],
  ['高齢者', 'こうれいしゃ'],
  ['障害者', 'しょうがいしゃ'],
  ['乳幼児', 'にゅうようじ'],
  ['子育て', 'こそだて'],
  ['児童', 'じどう'],
  ['幼稚園', 'ようちえん'],
  ['小学校', 'しょうがっこう'],
  ['中学校', 'ちゅうがっこう'],
  ['町丁目', 'ちょうちょうめ'],
  ['町会', 'ちょうかい'],
  ['自治会', 'じちかい'],
  ['品川区', 'しながわく'],
  ['東京都', 'とうきょうと'],
  ['大井町', 'おおいまち'],
  ['五反田', 'ごたんだ'],
  ['武蔵小山', 'むさしこやま'],
  ['天王洲', 'てんのうず'],
  ['旗の台', 'はたのだい'],
  ['目黒川', 'めぐろがわ'],
  ['立会川', 'たちあいがわ'],
  ['荏原', 'えばら'],
  ['戸越', 'とごし'],
  ['中延', 'なかのぶ'],
  ['大崎', 'おおさき'],
  ['大井', 'おおい'],
  ['八潮', 'やしお'],
  ['勝島', 'かつしま'],
  ['豊町', 'ゆたかちょう'],
  ['二葉', 'ふたば'],
  ['平塚', 'ひらつか'],
  ['小山', 'こやま'],
  ['品川', 'しながわ'],
  ['水門', 'すいもん'],
  ['河川', 'かせん'],
  ['公園', 'こうえん'],
  ['広場', 'ひろば'],
  ['鉄道', 'てつどう'],
  ['施設', 'しせつ'],
  ['危険', 'きけん'],
  ['安全', 'あんぜん'],
  ['確認', 'かくにん'],
  ['診断', 'しんだん'],
  ['検索', 'けんさく'],
  ['表示', 'ひょうじ'],
  ['地域', 'ちいき'],
  ['防災', 'ぼうさい'],
  ['災害', 'さいがい'],
  ['現在地', 'げんざいち'],
  ['自宅', 'じたく'],
  ['家族', 'かぞく'],
  ['合流', 'ごうりゅう'],
  ['訓練', 'くんれん'],
  ['印刷', 'いんさつ'],
  ['最寄り', 'もより'],
  ['距離', 'きょり'],
  ['徒歩', 'とほ'],
  ['階数', 'かいすう'],
];

const RUBY_REGEX = new RegExp(
  `(${[...RUBY_DICTIONARY]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})`,
  'g'
);

const RUBY_MAP = new Map<string, string>(RUBY_DICTIONARY);

/**
 * UIラベル翻訳辞書（日本語 / やさしい日本語 / English / 中文 / 한국어）
 */
const MESSAGES = {
  ja: {
    appTitle: '品川区 3D防災マップ',
    appSubtitle: 'Shinagawa 3D Hazard & Disaster Platform',
    tabLayers: 'レイヤー',
    tabRegion: '地域',
    tabPins: 'ピン',
    groupHazard: '災害想定',
    groupSpots: 'スポット',
    groupBoundaries: '境界図',
    presetTitle: '目的別ワンタップ表示',
    searchHazard: '災害想定を検索（例: 洪水, 高潮, 液状化）',
    searchSpots: '避難所・スポットを検索（例: 避難所, トイレ, 給水）',
    searchBoundaries: '境界図・3Dモデルを検索（例: 町会, 3D建築物）',
    catAll: 'すべて',
    catWater: '水害',
    catEarthquake: '地震',
    catLandslide: '土砂',
    showAll: 'すべて表示',
    hideAll: 'すべて非表示',
    expandAll: 'すべて開く',
    collapseAll: 'すべて閉じる',
    noLayersFound: '該当するレイヤーが見つかりません。',
    rubyLabel: 'ふりがな',
    jmaNone: '気象庁ライブ（品川区）：発表中の警報・注意報なし',
    jmaUnavailable: '気象庁（品川区）：警報・注意報を取得できません',
    jmaPrefix: '気象庁ライブ（品川区）：',
    diagTitle: '総合防災カルテ',
    diagPrint: 'A4印刷',
    diagElevation: '海抜標高（1m DEM）',
    diagLiquefaction: '液状化リスク（R7公式）',
    diagSeismic: '都心南部直下（最大）',
    diagRegionalRisk: '地域危険度（第9回）',
    diagNearestShelters: '最寄りの公式避難所 TOP 3',
    diagNearestResources: '周辺の防災拠点（最寄り距離）',
    diagSupports: '品川区×東京都 防災支援制度ナビ',
    diagDetailedMatch: '詳細マッチング診断',
    elevTitle: 'クリック地点の海抜標高',
    elevDiagnose: '防災カルテ診断',
    elevAddPin: 'マイピン登録',
    prepTitle: '在宅避難・備蓄診断 ＆ 警戒レベル発令基準',
    prepTabStockpile: 'マンション在宅避難・備蓄',
    prepTabAlerts: '風水害 警戒レベル・発令基準',
    prepTabReunion: '家族合流プラン',
    prepTabTimeline: 'マイ・タイムライン作成',
    prepTabSupports: '品川区×東京都 支援制度',
    emergencyBanner: '',
  },
  'ja-easy': {
    appTitle: 'しながわく 3D ぼうさいマップ',
    appSubtitle: 'やさしいにほんご・ふりがな たいおう',
    tabLayers: 'ちず',
    tabRegion: 'まち',
    tabPins: 'ピン',
    groupHazard: 'きけん',
    groupSpots: 'ひなん・ばしょ',
    groupBoundaries: 'さかいめ',
    presetTitle: 'ワンタップで みる',
    searchHazard: 'きけんを さがす（れい: こうずい, じしん）',
    searchSpots: 'にげるばしょを さがす（れい: ひなんじょ, トイレ）',
    searchBoundaries: 'まちの さかいめを さがす（れい: ちょうかい）',
    catAll: 'ぜんぶ',
    catWater: 'みず',
    catEarthquake: 'じしん',
    catLandslide: 'がけ',
    showAll: 'ぜんぶ だす',
    hideAll: 'ぜんぶ けす',
    expandAll: 'ぜんぶ ひらく',
    collapseAll: 'ぜんぶ とじる',
    noLayersFound: 'あてはまる ものが みつかりません。',
    rubyLabel: 'ふりがな',
    jmaNone: 'いま 品川区に でている けいほうは ありません',
    jmaUnavailable: '品川区の けいほう・ちゅういほうを かくにんできません',
    jmaPrefix: 'いま 品川区に でている ちゅうい・けいほう：',
    diagTitle: 'このばしょの ぼうさいチェック',
    diagPrint: 'A4いんさつ',
    diagElevation: 'うみからの たかさ',
    diagLiquefaction: 'じめんが ゆるむ きけん',
    diagSeismic: 'おおじしんの ゆれ',
    diagRegionalRisk: 'まちの きけんど',
    diagNearestShelters: 'ちかくの ひなんじょ（にげるばしょ）3つ',
    diagNearestResources: 'ちかくの みず・びょういん・どのう',
    diagSupports: '品川区・東京都の おかねの しえん',
    diagDetailedMatch: 'くわしく チェック',
    elevTitle: 'えらんだ ばしょの たかさ',
    elevDiagnose: 'あんぜんチェック',
    elevAddPin: 'ピンを たてる',
    prepTitle: 'いえでの そなえ・にげる タイミング・しえん',
    prepTabStockpile: 'いえの そなえ',
    prepTabAlerts: 'あめ・たいふうの きじゅん',
    prepTabReunion: 'かぞくの ごうりゅう',
    prepTabTimeline: 'にげる けいかく',
    prepTabSupports: 'おかね・しえん',
    emergencyBanner:
      '【きんきゅう】かじ・きゅうきゅう：119 ／ けいさつ：110 ／ かぞくへの でんごん：171',
  },
  en: {
    appTitle: 'Shinagawa 3D Hazard Map',
    appSubtitle: 'Official Tokyo & Shinagawa Open Data',
    tabLayers: 'Layers',
    tabRegion: 'Areas',
    tabPins: 'Pins',
    groupHazard: 'Hazards',
    groupSpots: 'Spots',
    groupBoundaries: 'Bounds',
    presetTitle: 'One-Tap Presets',
    searchHazard: 'Search hazards (e.g. Flood, Tide, Quake)',
    searchSpots: 'Search spots (e.g. Shelter, Toilet, Water)',
    searchBoundaries: 'Search boundaries & 3D models',
    catAll: 'All',
    catWater: 'Water',
    catEarthquake: 'Quake',
    catLandslide: 'Slope',
    showAll: 'Show All',
    hideAll: 'Hide All',
    expandAll: 'Expand All',
    collapseAll: 'Collapse All',
    noLayersFound: 'No matching layers found.',
    rubyLabel: 'Furigana',
    jmaNone: 'JMA Live (Shinagawa): No active warnings',
    jmaUnavailable: 'JMA (Shinagawa): Warnings and advisories unavailable',
    jmaPrefix: 'JMA Live (Shinagawa): ',
    diagTitle: 'Disaster Risk Report',
    diagPrint: 'Print A4',
    diagElevation: 'Elevation (1m DEM)',
    diagLiquefaction: 'Liquefaction Risk',
    diagSeismic: 'Max Quake Intensity',
    diagRegionalRisk: 'Area Risk Rank',
    diagNearestShelters: 'Nearest Official Shelters (TOP 3)',
    diagNearestResources: 'Nearby Emergency Resources',
    diagSupports: 'Shinagawa × Tokyo Support Programs',
    diagDetailedMatch: 'Subsidy Matcher',
    elevTitle: 'Elevation at Clicked Point',
    elevDiagnose: 'Risk Report',
    elevAddPin: 'Add My Pin',
    prepTitle: 'Preparedness, Alerts, Family Plan & Subsidies',
    prepTabStockpile: 'Home Stockpile',
    prepTabAlerts: 'Flood Alerts & Cams',
    prepTabReunion: 'Family Reunion',
    prepTabTimeline: 'My Timeline',
    prepTabSupports: 'Tokyo × Shinagawa Support',
    emergencyBanner:
      'Emergency: 119 (Fire/Ambulance) | 110 (Police) | 171 (Disaster Voice Mail)',
  },
  zh: {
    appTitle: '品川区 3D防灾地图',
    appSubtitle: '品川区・东京都官方公开数据',
    tabLayers: '图层',
    tabRegion: '地区',
    tabPins: '标记',
    groupHazard: '灾害预测',
    groupSpots: '避难设施',
    groupBoundaries: '边界图',
    presetTitle: '一键场景切换',
    searchHazard: '搜索灾害预测（例：洪水、高潮、地震）',
    searchSpots: '搜索避难所与设施（例：避难所、厕所、供水）',
    searchBoundaries: '搜索行政边界与3D建筑',
    catAll: '全部',
    catWater: '水灾',
    catEarthquake: '地震',
    catLandslide: '泥石流',
    showAll: '全部显示',
    hideAll: '全部隐藏',
    expandAll: '全部展开',
    collapseAll: '全部收起',
    noLayersFound: '未找到匹配的图层。',
    rubyLabel: '假名注音',
    jmaNone: '气象厅实时（品川区）：目前无警报・注意报',
    jmaUnavailable: '气象厅（品川区）：无法获取警报和注意报',
    jmaPrefix: '气象厅实时（品川区）：',
    diagTitle: '综合防灾诊断卡',
    diagPrint: 'A4打印',
    diagElevation: '海拔高度（1m DEM）',
    diagLiquefaction: '土壤液化风险',
    diagSeismic: '首都直下地震最大震度',
    diagRegionalRisk: '地域危险度（第9次）',
    diagNearestShelters: '最近的官方避难所 TOP 3',
    diagNearestResources: '周边防灾设施（最近距离）',
    diagSupports: '品川区×东京都 防灾补助与支援制度',
    diagDetailedMatch: '补助金匹配诊断',
    elevTitle: '点击位置海拔高度',
    elevDiagnose: '综合防灾诊断',
    elevAddPin: '添加我的标记',
    prepTitle: '居家避难储备・警戒级别・家庭汇合・补助制度',
    prepTabStockpile: '居家避难储备',
    prepTabAlerts: '风雨水灾警戒与监控',
    prepTabReunion: '家庭汇合方案',
    prepTabTimeline: '我的防灾时间线',
    prepTabSupports: '品川区×东京都 支援制度',
    emergencyBanner:
      '紧急联络：火警/急救 119 ｜ 报警 110 ｜ 灾害留言电话 171',
  },
  ko: {
    appTitle: '시나가와구 3D 방재지도',
    appSubtitle: '시나가와구·도쿄도 공식 오픈데이터',
    tabLayers: '레이어',
    tabRegion: '지역',
    tabPins: '내 핀',
    groupHazard: '재해예측',
    groupSpots: '대피시설',
    groupBoundaries: '경계도',
    presetTitle: '원탭 시나리오 보기',
    searchHazard: '재해예측 검색 (예: 홍수, 해일, 지진)',
    searchSpots: '대피소·시설 검색 (예: 대피소, 화장실, 급수)',
    searchBoundaries: '경계도·3D 건물 검색',
    catAll: '전체',
    catWater: '수해',
    catEarthquake: '지진',
    catLandslide: '산사태',
    showAll: '모두 표시',
    hideAll: '모두 숨김',
    expandAll: '모두 펼치기',
    collapseAll: '모두 접기',
    noLayersFound: '일치하는 레이어가 없습니다.',
    rubyLabel: '후리가나',
    jmaNone: '기상청 실시간(시나가와구): 발효 중인 경보·주의보 없음',
    jmaUnavailable: '기상청(시나가와구): 경보·주의보를 가져올 수 없습니다',
    jmaPrefix: '기상청 실시간(시나가와구): ',
    diagTitle: '종합 방재 진단 카드',
    diagPrint: 'A4 인쇄',
    diagElevation: '해발 고도 (1m DEM)',
    diagLiquefaction: '액상화 위험도',
    diagSeismic: '최대 예상 진도',
    diagRegionalRisk: '지역 위험도 (제9회)',
    diagNearestShelters: '가장 가까운 공식 대피소 TOP 3',
    diagNearestResources: '주변 방재 거점 (최단 거리)',
    diagSupports: '시나가와구×도쿄도 방재 지원제도',
    diagDetailedMatch: '보조금 매칭 진단',
    elevTitle: '클릭 지점 해발 고도',
    elevDiagnose: '방재 진단',
    elevAddPin: '내 핀 등록',
    prepTitle: '재택 대피 비축·경계 레벨·가족 합류·지원제도',
    prepTabStockpile: '재택 대피 비축',
    prepTabAlerts: '풍수해 경계·라이브캠',
    prepTabReunion: '가족 합류 플랜',
    prepTabTimeline: '마이 타임라인',
    prepTabSupports: '시나가와구×도쿄도 지원제도',
    emergencyBanner:
      '긴급 연락: 화재·구급 119 | 경찰 110 | 재해용 전언 다이얼 171',
  },
} as const;

export type MessageKey = keyof typeof MESSAGES.ja;

const SCENARIO_LABELS: Record<string, Partial<Record<AppLocale, string>>> = {
  flood: {
    'ja-easy': 'おおあめ・こうずい',
    en: 'Flood / Typhoon',
    zh: '洪水・台风',
    ko: '홍수·태풍',
  },
  earthquake: {
    'ja-easy': 'おおじしん',
    en: 'Earthquake',
    zh: '直下地震',
    ko: '직하지진',
  },
  hightide: {
    'ja-easy': 'うみの たかしお',
    en: 'Storm Surge',
    zh: '高潮・海湾',
    ko: '해일·연안',
  },
  accessibility: {
    'ja-easy': 'おとしより・くるまいす',
    en: 'Accessible',
    zh: '高龄・无障碍',
    ko: '고령자·배리어프리',
  },
  childcare: {
    'ja-easy': 'こども・あかちゃん',
    en: 'Childcare',
    zh: '育儿家庭',
    ko: '육아 가정',
  },
  pet: {
    'ja-easy': 'ペットと にげる',
    en: 'With Pets',
    zh: '携带宠物避难',
    ko: '반려동물 대피',
  },
};

interface I18nContextValue {
  locale: AppLocale;
  rubyEnabled: boolean;
  setLocale: (next: AppLocale) => void;
  setRubyEnabled: (next: boolean) => void;
  t: (key: MessageKey) => string;
  tScenario: (id: string, fallback: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function loadInitialLocale(): AppLocale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (
      saved === 'ja' ||
      saved === 'ja-easy' ||
      saved === 'en' ||
      saved === 'zh' ||
      saved === 'ko'
    ) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'ja';
}

function loadInitialRuby(): boolean {
  try {
    return window.localStorage.getItem(RUBY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(loadInitialLocale);
  const [rubyEnabled, setRubyState] = useState<boolean>(loadInitialRuby);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    // 「やさしい日本語」を選んだ場合は自動でふりがなONにする（後からOFFも可）
    if (next === 'ja-easy') {
      setRubyState(true);
      try {
        window.localStorage.setItem(RUBY_STORAGE_KEY, 'true');
      } catch {
        // ignore
      }
    }
  }, []);

  const setRubyEnabled = useCallback((next: boolean) => {
    setRubyState(next);
    try {
      window.localStorage.setItem(RUBY_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const opt =
      LOCALE_OPTIONS.find((o) => o.code === locale) ?? LOCALE_OPTIONS[0];
    document.documentElement.lang = opt.htmlLang;
    document.body.dataset.ruby =
      rubyEnabled && (locale === 'ja' || locale === 'ja-easy') ? 'on' : 'off';
  }, [locale, rubyEnabled]);

  const t = useCallback(
    (key: MessageKey) => MESSAGES[locale][key] ?? MESSAGES.ja[key],
    [locale]
  );

  const tScenario = useCallback(
    (id: string, fallback: string) => SCENARIO_LABELS[id]?.[locale] ?? fallback,
    [locale]
  );

  const value = useMemo(
    () => ({ locale, rubyEnabled, setLocale, setRubyEnabled, t, tScenario }),
    [locale, rubyEnabled, setLocale, setRubyEnabled, t, tScenario]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'ja',
      rubyEnabled: false,
      setLocale: () => {},
      setRubyEnabled: () => {},
      t: (k) => MESSAGES.ja[k],
      tScenario: (_id, fallback) => fallback,
    };
  }
  return ctx;
}

/**
 * ルビON（かつ日本語 / やさしい日本語）のとき、防災・品川区用語へ自動的に <ruby> ふりがなを付与するコンポーネント
 */
export function RubyText({ text }: { text: string }) {
  const { locale, rubyEnabled } = useI18n();
  if (!rubyEnabled || (locale !== 'ja' && locale !== 'ja-easy') || !text) {
    return <>{text}</>;
  }

  const parts = text.split(RUBY_REGEX);
  return (
    <>
      {parts.map((part, idx) => {
        const reading = RUBY_MAP.get(part);
        if (!reading) {
          return <Fragment key={idx}>{part}</Fragment>;
        }
        return (
          <ruby key={idx} className="universal-ruby">
            {part}
            <rp>(</rp>
            <rt>{reading}</rt>
            <rp>)</rp>
          </ruby>
        );
      })}
    </>
  );
}
