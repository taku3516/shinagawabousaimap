import {
  CheckCircle2,
  ExternalLink,
  Landmark,
  Phone,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';

export interface SubsidyMatchContext {
  townName?: string | null;
  elevationMeters?: number | null;
  fireRank?: number | null;
  totalRank?: number | null;
  liquefactionRank?: 'high' | 'medium' | 'low' | null;
}

interface SubsidyMatcherPanelProps {
  context?: SubsidyMatchContext;
  compact?: boolean;
}

type HousingKind = 'house' | 'mansion_owner' | 'rental';
type BuildEra = 'pre1981' | '1981_2000' | 'post2000';
type SubsidyCategory =
  | 'all'
  | 'home_safety'
  | 'seismic_mokumitsu'
  | 'mansion'
  | 'care_community';

interface MatchedSubsidy {
  id: string;
  category: Exclude<SubsidyCategory, 'all'>;
  categoryLabel: string;
  jurisdiction: '品川区' | '東京都' | '品川区×東京都';
  title: string;
  maxAmountLabel: string;
  summary: string;
  matchReason: string;
  contactOffice?: string;
  caution?: string;
  sourceLabel: string;
  url: string;
  priority: number;
}

/** 品川区公式 不燃化特区・木密重点整備地域の主要対象町名（豊町4-6・二葉3-4・西大井6・補助29号線沿道・荏原地区等） */
const MOKUMITSU_TOWN_PREFIXES = [
  '豊町4',
  '豊町5',
  '豊町6',
  '豊町四',
  '豊町五',
  '豊町六',
  '二葉3',
  '二葉4',
  '二葉三',
  '二葉四',
  '西大井6',
  '西大井六',
  '荏原',
  '中延',
  '西中延',
  '東中延',
  '戸越',
  '平塚',
  '旗の台',
  '小山',
];

function isLikelyMokumitsuTown(townName?: string | null): boolean {
  if (!townName) return false;
  return MOKUMITSU_TOWN_PREFIXES.some((p) => townName.includes(p));
}

const CATEGORY_TABS: Array<{ id: SubsidyCategory; label: string }> = [
  { id: 'all', label: 'すべて' },
  { id: 'home_safety', label: '火災・転倒・水害・塀' },
  { id: 'seismic_mokumitsu', label: '耐震・木密不燃化' },
  { id: 'mansion', label: 'マンション防災' },
  { id: 'care_community', label: '要配慮者・学び' },
];

export function SubsidyMatcherPanel({
  context,
  compact = false,
}: SubsidyMatcherPanelProps) {
  const autoLowLand =
    context?.elevationMeters !== null &&
    context?.elevationMeters !== undefined &&
    context.elevationMeters < 5;
  const autoMokumitsu =
    isLikelyMokumitsuTown(context?.townName) ||
    (context?.fireRank !== null &&
      context?.fireRank !== undefined &&
      context.fireRank >= 4);

  const [housing, setHousing] = useState<HousingKind>('mansion_owner');
  const [buildEra, setBuildEra] = useState<BuildEra>('1981_2000');
  const [isSeniorOrDisabled, setIsSeniorOrDisabled] = useState(false);
  const [isFloodProne, setIsFloodProne] = useState<boolean>(autoLowLand);
  const [isMokumitsu, setIsMokumitsu] = useState<boolean>(autoMokumitsu);
  const [activeCategory, setActiveCategory] = useState<SubsidyCategory>('all');

  const matchedPrograms = useMemo<MatchedSubsidy[]>(() => {
    const list: MatchedSubsidy[] = [];

    // 1. 品川区：感震ブレーカー設置費用の一部補助
    list.push({
      id: 'kanshinn-breaker',
      category: 'home_safety',
      categoryLabel: '火災対策',
      jurisdiction: '品川区',
      title: '感震ブレーカー設置費用の一部補助（区内全域）',
      maxAmountLabel: isSeniorOrDisabled
        ? '分電盤：7/8補助（上限10万円・高齢者/障害者等）／コンセント型：全額（上限3万円）'
        : '分電盤：5/6補助（上限8万円）／アース付コンセント型：全額（上限3万円）',
      summary:
        '大地震後の停電復旧時に起きる「通電火災」を防ぐ感震ブレーカー（分電盤内蔵型・接続型／アース付コンセント型）の設置費用を補助。条件により東京都・国の補助上乗せあり。',
      matchReason:
        housing === 'rental'
          ? '賃貸住宅でもアース付コンセント型（上限3万円）や所有者承諾を得た分電盤タイプで利用可能です。'
          : isSeniorOrDisabled
          ? '高齢者・障害者等世帯に該当するため、分電盤タイプの補助率が7/8（上限10万円）へ拡充されます。'
          : '品川区全域の既設住宅が対象です。',
      contactOffice: '品川区 防災課',
      caution: '購入・設置工事前の事前申請が必要です（賃貸の分電盤タイプは所有者承諾要）。',
      sourceLabel: '品川区公式「感震ブレーカー設置費用の一部補助」',
      url: 'https://www.city.shinagawa.tokyo.jp/PC/bosai/bosai-shien/hogo/1003393.html',
      priority: 100,
    });

    // 2. 品川区：家具類転倒等対策器具購入費助成金（一般世帯）
    list.push({
      id: 'furniture-fix',
      category: 'home_safety',
      categoryLabel: '転倒対策',
      jurisdiction: '品川区',
      title: '家具類転倒等対策器具購入費助成金',
      maxAmountLabel: '購入費の1/2（上限5,000円）',
      summary:
        '突っ張り棒・L字金具・ベルト式器具・扉ロック・粘着マット・ガラス飛散防止フィルム等（区指定事業者からの購入）の購入費を助成。',
      matchReason:
        '品川区に住民登録があり居住住宅へ設置する全世帯（持ち家・賃貸問わず）が対象です。',
      contactOffice: '品川区 防災課',
      sourceLabel: '品川区公式「家庭への支援（防災）」',
      url: 'https://www.city.shinagawa.tokyo.jp/PC/bosai/bosai-shien/hogo/1003389.html',
      priority: 91,
    });

    // 3. 品川区：高齢者・障害者等の家具転倒防止器具の購入および取付助成
    if (isSeniorOrDisabled || housing !== 'rental') {
      list.push({
        id: 'senior-furniture-install',
        category: 'care_community',
        categoryLabel: '高齢者・障害者支援',
        jurisdiction: '品川区',
        title: '高齢者・障害者等 家具転倒防止器具の購入および取付助成',
        maxAmountLabel: '器具購入費・取付費用の助成（上限最大2万円等・世帯要件あり）',
        summary:
          '65歳以上のみの世帯、障害者のみの世帯、要介護3以上の65歳以上または2級（度）以上の障害者がいる世帯等を対象に、家具転倒防止器具の購入・取付費用を助成。',
        matchReason: isSeniorOrDisabled
          ? '高齢者・障害者世帯に該当するため、一般の購入費助成（上限5,000円）より手厚い「購入＋取付支援」の対象候補となります。'
          : 'ご親族に高齢者・障害者のみの世帯がある場合に活用できる品川区独自の取付支援制度です。',
        contactOffice: '品川区 高齢者地域支援課 高齢者住宅担当（03-5742-6735）',
        sourceLabel: '品川区公式「高齢者等の家具転倒防止器具の購入・取付助成」',
        url: 'https://www.city.shinagawa.tokyo.jp/PC/bosai/bosai-shien/hogo/1003389.html',
        priority: isSeniorOrDisabled ? 99 : 62,
      });
    }

    // 4. 品川区：止水板設置等助成（防水板設置工事助成）
    if (isFloodProne || housing === 'mansion_owner' || housing === 'house') {
      list.push({
        id: 'shisuiban',
        category: 'home_safety',
        categoryLabel: '水害・浸水対策',
        jurisdiction: '品川区',
        title: '止水板設置等助成（防水板設置工事助成）',
        maxAmountLabel:
          housing === 'mansion_owner'
            ? '個人：4/5（上限100万円）／法人・管理組合：3/5（上限150万円）'
            : '個人：設置費用の4/5（上限100万円 ※区外住民登録は上限50万円）',
        summary:
          '大雨・河川洪水・高潮による住宅・マンションエントランス・地下室・電気室・店舗への浸水を防ぐ止水板設置工事費を助成（区内全域の建築物対象）。',
        matchReason: isFloodProne
          ? `${
              context?.elevationMeters !== null &&
              context?.elevationMeters !== undefined
                ? `海抜 ${context.elevationMeters.toFixed(1)}m の低地・`
                : ''
            }浸水リスクがあるため、1階や受変電設備の浸水対策として最優先で検討価値が高い助成です。`
          : '区内全域の戸建て・マンション・店舗が対象。受変電設備の水没による停電防止にも有効です。',
        contactOffice: '品川区 河川下水道課',
        caution: '必ず製品手配・契約・着工前（交付決定前）に事前申請が必要です。',
        sourceLabel: '品川区公式「止水板設置等助成（防水板設置工事助成）」',
        url: 'https://www.city.shinagawa.tokyo.jp/PC/kankyo/gesuidou/shisui/1010647.html',
        priority: isFloodProne ? 98 : 68,
      });
    }

    // 5. 品川区：コンクリートブロック塀等安全化支援事業・歩道状スペース連続化支援
    if (housing !== 'rental') {
      list.push({
        id: 'block-wall',
        category: 'home_safety',
        categoryLabel: 'ブロック塀対策',
        jurisdiction: '品川区',
        title: 'コンクリートブロック塀等安全化支援 ＆ 歩道状スペース連続化支援',
        maxAmountLabel: '危険なブロック塀撤去・建替え支援／歩道状スペース撤去等 限度額40万円など',
        summary:
          '道路等に面する倒壊の危険があるコンクリートブロック塀等の撤去・安全なフェンスや生垣への建替え（緑豊かな街なみづくり助成との関連含む）を支援。',
        matchReason:
          '大地震時のブロック塀倒壊による避難路閉塞・人身事故を防ぐため、戸建て・集合住宅の所有者向けに実施されています。',
        contactOffice: '品川区 建築課・都市計画課',
        caution: '撤去工事着手前の事前相談・申請が必要です。',
        sourceLabel: '品川区公式「コンクリートブロック塀等安全化支援事業」',
        url: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
        priority: housing === 'house' ? 84 : 58,
      });
    }

    // 6. 品川区×東京都：不燃化特区支援制度
    if (isMokumitsu && housing !== 'rental') {
      list.push({
        id: 'funenka-tokku',
        category: 'seismic_mokumitsu',
        categoryLabel: '木密・不燃化特区',
        jurisdiction: '品川区×東京都',
        title: '不燃化特区支援制度（解体除却・建替え・引越し助成／税減免）',
        maxAmountLabel: '解体費・耐火建築物建替え費・転居費助成 ＋ 専門家無料派遣 ＋ 税減免',
        summary:
          '豊町4〜6丁目・二葉3〜4丁目・西大井6丁目・補助29号線沿道等の重点整備地域で、老朽建築物の解体除却、耐火・準耐火建築物への建替え、引越し費、弁護士・建築士等の無料派遣、固定資産税・都市計画税減免を実施。',
        matchReason: context?.townName
          ? `「品川区 ${context.townName}」周辺は不燃化特区または火災危険度の高いエリアに該当する可能性があります。`
          : '木造住宅密集地域での建替え・除却に東京都と品川区が連携して手厚い支援を行っています。',
        contactOffice: '品川区 都市環境部 木密整備推進課（03-5742-6925 / 03-5742-6779）',
        caution: '正確な区域該当の有無は必ず木密整備推進課または公式区域図でご確認ください。',
        sourceLabel: '品川区公式「不燃化特区支援事業」',
        url: 'https://www.city.shinagawa.tokyo.jp/kankyo/kankyo-toshiseibi/kankyo-toshiseibi-shien/kankyo-toshiseibi-shien-funenkatoru/1004406.html',
        priority: 96,
      });
    }

    // 7. 品川区×東京都：木造住宅 耐震診断・補強設計・耐震改修・除却助成
    if (buildEra !== 'post2000' && housing === 'house') {
      list.push({
        id: 'wood-taishin',
        category: 'seismic_mokumitsu',
        categoryLabel: '耐震化支援',
        jurisdiction: '品川区×東京都',
        title: '木造住宅 耐震診断・補強設計・耐震改修・除却助成',
        maxAmountLabel: '建築士による耐震診断・補強設計・耐震改修・解体除却の総合助成（電子申請可）',
        summary:
          '平成12年（2000年）5月31日以前に着工された木造住宅等を対象に、専門家（建築士）派遣による耐震診断から補強設計・耐震改修工事・老朽木造の除却まで段階的に助成。',
        matchReason:
          buildEra === 'pre1981'
            ? '1981年（昭和56年）以前の旧耐震基準建築物のため、倒壊リスク軽減に向けた最優先の支援制度です。'
            : '2000年5月以前着工の木造住宅も品川区の耐震化総合支援メニューの対象となります。',
        contactOffice: '品川区 建築課 耐震化促進担当（本庁舎6階）',
        caution: '年度ごとの受付期間・予算枠があるため、着工前に事前相談してください。',
        sourceLabel: '品川区公式「耐震化支援事業」',
        url: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
        priority: buildEra === 'pre1981' ? 97 : 86,
      });
    }

    // 8. 品川区×東京都：分譲マンション 耐震化アドバイザー派遣
    if (housing === 'mansion_owner' && buildEra === 'pre1981') {
      list.push({
        id: 'mansion-taishin-advisor',
        category: 'mansion',
        categoryLabel: 'マンション耐震',
        jurisdiction: '品川区×東京都',
        title: '分譲マンション 耐震化アドバイザー派遣事業',
        maxAmountLabel: '耐震診断・耐震改修の合意形成に向けた専門家派遣',
        summary:
          '旧耐震分譲マンションの管理組合に対し、耐震化アドバイザーを派遣し、耐震診断・改修工事の進め方や合意形成をサポート。',
        matchReason:
          '1981年以前建築の分譲マンションに該当するため、管理組合での耐震化検討の第一歩として活用できます。',
        contactOffice: '品川区 建築課 耐震化促進担当（本庁舎6階）',
        sourceLabel: '品川区公式「耐震化支援事業（分譲マンション）」',
        url: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
        priority: 95,
      });
    }

    // 9. 東京都：東京とどまるマンション（登録・防災資器材・非常用電源等補助）
    if (housing === 'mansion_owner' || housing === 'rental') {
      list.push({
        id: 'todomaru-mansion',
        category: 'mansion',
        categoryLabel: 'マンション在宅避難',
        jurisdiction: '東京都',
        title: '東京とどまるマンション（防災資器材・非常用電源・止水板等の導入補助）',
        maxAmountLabel: '防災資器材購入補助・非常用電源/蓄電池/V2X導入補助・専門家派遣（町会連携で補助率引上あり）',
        summary:
          '東京都への情報登録により、簡易トイレ・防災キャビネット・給水タンク・マンホールトイレ等の備蓄資器材購入補助や、停電時の非常用電源・太陽光・止水板・EV閉じ込め防止対策・給排水管点検等の専門家派遣を受けられます。',
        matchReason:
          housing === 'mansion_owner'
            ? '管理組合単位で東京都の大型補助メニューを活用でき、町会との合同訓練で補助率引上げの対象にもなります。'
            : 'お住まいのマンション管理組合へ登録・制度活用を提案する際の公式根拠として使えます。',
        contactOffice: '東京都住宅政策本部（東京都マンションポータルサイト）',
        caution: '補助申請には原則として事前の「東京とどまるマンション」登録が必要です。',
        sourceLabel: '東京都住宅政策本部「東京とどまるマンション」',
        url: 'https://www.mansion-tokyo.metro.tokyo.lg.jp/',
        priority: housing === 'mansion_owner' ? 94 : 64,
      });
    }

    // 10. 東京都：感震ブレーカー購入費補助（住宅事業者向け・新築/リフォーム）
    if (housing !== 'rental') {
      list.push({
        id: 'tokyo-breaker-builder',
        category: 'home_safety',
        categoryLabel: '東京都・火災対策',
        jurisdiction: '東京都',
        title: '東京都 感震ブレーカー購入費補助金（新築・リフォーム時の住宅事業者向け）',
        maxAmountLabel: '対象経費の1/2（上限3万円／新築・リフォーム時）',
        summary:
          '都内で新築住宅の施工やリフォーム工事を行う住宅事業者が分電盤内蔵型等の感震ブレーカーを設置する際の購入費用を東京都が補助。',
        matchReason:
          '建替えやリフォームを予定されている場合、施工事業者を通じて東京都の補助活用を相談できます。',
        contactOffice: '東京都（防災・住宅関連窓口）',
        sourceLabel: '東京都公式「感震ブレーカーの普及促進・補助制度」',
        url: 'https://www.bousai.metro.tokyo.lg.jp/',
        priority: 66,
      });
    }

    // 11. 品川区：避難行動要支援者支援 ＆ 個別避難計画
    list.push({
      id: 'individual-evac-plan',
      category: 'care_community',
      categoryLabel: '要配慮者支援',
      jurisdiction: '品川区',
      title: '避難行動要支援者支援 ＆ 個別避難計画（品川区避難支援個別計画書）',
      maxAmountLabel: '無料（防災・福祉・保健部門連携による個別計画作成・福祉避難所連携）',
      summary:
        '高齢者・要介護者・障害者など自力避難が難しい方を対象に、誰の支援でどの経路・避難先（福祉避難所等）へ避難するかを事前に定める個別避難計画の作成を推進。',
      matchReason: isSeniorOrDisabled
        ? '高齢者・障害者世帯に該当するため、災害時の孤立防止・福祉避難所への円滑な誘導に向けて事前相談をおすすめします。'
        : 'ご家族に高齢の方・介護が必要な方がいる場合に必ず確認しておきたい品川区の制度です。',
      contactOffice: '品川区 防災課・福祉部各担当課',
      sourceLabel: '品川区公式「要配慮者・個別避難計画」',
      url: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
      priority: isSeniorOrDisabled ? 97 : 60,
    });

    // 12. 品川区：しながわ防災学校 ＆ 防災用品販売あっせん
    list.push({
      id: 'bousai-school',
      category: 'care_community',
      categoryLabel: '防災の学び・備蓄',
      jurisdiction: '品川区',
      title: 'しながわ防災学校 ＆ 防災用品販売あっせん・携帯トイレ配布',
      maxAmountLabel: '受講無料（区民・マンション管理組合・町会向け）／防災用品あっせん価格',
      summary:
        '講義や体験で実践的な防災知識を学べる「しながわ防災学校」（マンションコース・地域防災等）のほか、家具転倒防止器具や簡易感震ブレーカー等のあっせん販売・携帯トイレ普及を実施。',
      matchReason:
        '初めて防災対策を始めるご家庭からマンション管理組合・町会役員まで幅広く活用できます。',
      contactOffice: '品川区 防災課',
      sourceLabel: '品川区公式「しながわ防災学校」「防災用品販売あっせん」',
      url: 'https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html',
      priority: 72,
    });

    return list.sort((a, b) => b.priority - a.priority);
  }, [housing, buildEra, isSeniorOrDisabled, isFloodProne, isMokumitsu, context]);

  const filteredPrograms = useMemo(
    () =>
      activeCategory === 'all'
        ? matchedPrograms
        : matchedPrograms.filter((p) => p.category === activeCategory),
    [matchedPrograms, activeCategory]
  );

  return (
    <div className={`subsidy-matcher ${compact ? 'is-compact' : ''}`}>
      <div className="subsidy-matcher-head">
        <div className="subsidy-matcher-title">
          <Sparkles size={14} />
          <span>東京都 × 品川区 防災補助金・支援制度 ダブルマッチング診断</span>
        </div>
        {context?.townName && (
          <span className="subsidy-context-pill">
            診断地点連動：品川区 {context.townName}
          </span>
        )}
      </div>

      <div className="subsidy-form-grid">
        <label className="prep-field">
          <span>① 住居タイプ</span>
          <select
            value={housing}
            onChange={(e) => setHousing(e.target.value as HousingKind)}
          >
            <option value="mansion_owner">分譲マンション（区分所有・管理組合）</option>
            <option value="house">戸建て住宅（持ち家）</option>
            <option value="rental">賃貸マンション・アパート</option>
          </select>
        </label>

        <label className="prep-field">
          <span>② 建築年（耐震基準）</span>
          <select
            value={buildEra}
            onChange={(e) => setBuildEra(e.target.value as BuildEra)}
          >
            <option value="pre1981">1981年5月以前（旧耐震）</option>
            <option value="1981_2000">1981年6月〜2000年5月</option>
            <option value="post2000">2000年6月以降</option>
          </select>
        </label>
      </div>

      <div className="prep-checks subsidy-checks">
        <label>
          <input
            type="checkbox"
            checked={isSeniorOrDisabled}
            onChange={(e) => setIsSeniorOrDisabled(e.target.checked)}
          />
          高齢者（65歳以上）・障害者・要介護者の世帯
        </label>
        <label>
          <input
            type="checkbox"
            checked={isFloodProne}
            onChange={(e) => setIsFloodProne(e.target.checked)}
          />
          低地・浸水想定エリア（1階・半地下等）
        </label>
        <label>
          <input
            type="checkbox"
            checked={isMokumitsu}
            onChange={(e) => setIsMokumitsu(e.target.checked)}
          />
          木密・不燃化特区エリア（豊町・二葉・西大井・荏原等）
        </label>
      </div>

      <div className="subsidy-cat-tabs" role="tablist">
        {CATEGORY_TABS.map((ct) => {
          const count =
            ct.id === 'all'
              ? matchedPrograms.length
              : matchedPrograms.filter((p) => p.category === ct.id).length;
          return (
            <button
              key={ct.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === ct.id}
              className={`subsidy-cat-tab ${activeCategory === ct.id ? 'is-active' : ''}`}
              onClick={() => setActiveCategory(ct.id)}
            >
              {ct.label} ({count})
            </button>
          );
        })}
      </div>

      <div className="subsidy-summary-bar">
        <CheckCircle2 size={14} />
        <span>
          該当候補：<strong>{filteredPrograms.length}件</strong>（全{matchedPrograms.length}件中）の公式支援・助成制度を表示中
        </span>
      </div>

      <div className="diagnosis-support-list">
        {filteredPrograms.map((sp) => (
          <div key={sp.id} className="diagnosis-support-card is-matched">
            <div className="support-card-top">
              <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                <span
                  className={`support-badge ${
                    sp.jurisdiction.includes('東京都') ? 'is-metro' : 'is-ward'
                  }`}
                >
                  <Landmark size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  {sp.jurisdiction}
                </span>
                <span className="subsidy-cat-pill">{sp.categoryLabel}</span>
              </div>
              <a
                href={sp.url}
                target="_blank"
                rel="noreferrer"
                className="support-link"
              >
                公式ページ <ExternalLink size={11} />
              </a>
            </div>
            <strong className="support-title">{sp.title}</strong>
            <div className="subsidy-amount-pill">{sp.maxAmountLabel}</div>
            <p className="support-reason">{sp.matchReason}</p>
            <p className="support-summary">{sp.summary}</p>
            {sp.contactOffice && (
              <div className="subsidy-contact-row">
                <Phone size={11} />
                <span>窓口：{sp.contactOffice}</span>
              </div>
            )}
            {sp.caution && <p className="subsidy-caution">⚠ {sp.caution}</p>}
            <div className="subsidy-source-line">出典：{sp.sourceLabel}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
