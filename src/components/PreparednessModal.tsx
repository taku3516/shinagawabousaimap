import {
  AlertTriangle,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Droplets,
  ExternalLink,
  Landmark,
  Printer,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DATA_SOURCES } from '../config/dataSources';

interface PreparednessModalProps {
  open: boolean;
  onClose: () => void;
}

interface OfficialPreparednessData {
  meta?: {
    sourceTitle?: string;
    license?: string;
    updatedAt?: string;
  };
  bousaiGoods: Array<{ item: string; price: string }>;
  alertLevels: Array<{
    level: string;
    info: string;
    action: string;
    issuer: string;
  }>;
  evacuationCriteria: Array<{
    hazardType: string;
    level: string;
    infoType: string;
    criteria: string;
    residentAction: string;
  }>;
  seismicSubsidies?: Array<{
    summary: string;
    docs: string;
  }>;
}

type ModalTab = 'stockpile' | 'alerts' | 'timeline' | 'supports';

let cachedData: OfficialPreparednessData | null = null;

export function PreparednessModal({ open, onClose }: PreparednessModalProps) {
  const [tab, setTab] = useState<ModalTab>('stockpile');
  const [official, setOfficial] = useState<OfficialPreparednessData | null>(
    () => cachedData
  );

  // 在宅避難・備蓄シミュレーター状態
  const [people, setPeople] = useState<number>(2);
  const [days, setDays] = useState<3 | 7>(7);
  const [housing, setHousing] = useState<'mansion_high' | 'mansion_low' | 'house'>(
    'mansion_high'
  );
  const [hasInfant, setHasInfant] = useState(false);
  const [hasSenior, setHasSenior] = useState(false);
  const [hasPet, setHasPet] = useState(false);

  // マイ・タイムライン入力状態
  const [tlArea, setTlArea] = useState('');
  const [tlShelter, setTlShelter] = useState('');
  const [tlContact, setTlContact] = useState('');
  const [tlNote, setTlNote] = useState('');

  useEffect(() => {
    if (!open || cachedData) return;
    fetch(DATA_SOURCES.localBoundaries.preparednessOfficialJson)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: OfficialPreparednessData | null) => {
        if (d) {
          cachedData = d;
          setOfficial(d);
        }
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  // 東京都防災ブック「東京くらし防災」「東京防災」公式基準値
  const waterLiters = people * 3 * days; // 1人1日3L
  const toiletUses = people * 5 * days; // 1人1日5回
  const meals = people * 3 * days; // 1人1日3食
  const gasCanisters = Math.max(3, Math.ceil((people * days) / 3));

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="品川区 在宅避難・備蓄診断と警戒レベル発令基準"
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div className="modal-title-row">
            <ClipboardCheck size={18} />
            <h2>在宅避難・備蓄診断 ＆ 警戒レベル発令基準</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="閉じる"
          >
            <X size={18} />
          </button>
        </div>

        <div className="prep-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'stockpile'}
            className={`prep-tab ${tab === 'stockpile' ? 'is-active' : ''}`}
            onClick={() => setTab('stockpile')}
          >
            <Building2 size={14} />
            <span>マンション在宅避難・備蓄</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'alerts'}
            className={`prep-tab ${tab === 'alerts' ? 'is-active' : ''}`}
            onClick={() => setTab('alerts')}
          >
            <AlertTriangle size={14} />
            <span>風水害 警戒レベル・発令基準</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'timeline'}
            className={`prep-tab ${tab === 'timeline' ? 'is-active' : ''}`}
            onClick={() => setTab('timeline')}
          >
            <CalendarClock size={14} />
            <span>マイ・タイムライン作成</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'supports'}
            className={`prep-tab ${tab === 'supports' ? 'is-active' : ''}`}
            onClick={() => setTab('supports')}
          >
            <Landmark size={14} />
            <span>品川区×東京都 支援制度</span>
          </button>
        </div>

        <div className="modal-body">
          {tab === 'stockpile' && (
            <div className="prep-section">
              <p className="modal-intro">
                品川区民の約8割はマンション等の集合住宅にお住まいです。東京都防災ブック「東京防災」・品川区防災計画の公式基準から、ご家庭に必要な在宅避難の備蓄目安を算出します。
              </p>

              <div className="prep-form-grid">
                <label className="prep-field">
                  <span>世帯人数</span>
                  <select
                    value={people}
                    onChange={(e) => setPeople(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n}人
                      </option>
                    ))}
                  </select>
                </label>

                <label className="prep-field">
                  <span>備蓄日数（推奨7日分）</span>
                  <select
                    value={days}
                    onChange={(e) =>
                      setDays(Number(e.target.value) === 3 ? 3 : 7)
                    }
                  >
                    <option value={7}>7日分（東京都・品川区推奨）</option>
                    <option value={3}>3日分（最低限の目安）</option>
                  </select>
                </label>

                <label className="prep-field">
                  <span>住居タイプ</span>
                  <select
                    value={housing}
                    onChange={(e) =>
                      setHousing(
                        e.target.value as
                          | 'mansion_high'
                          | 'mansion_low'
                          | 'house'
                      )
                    }
                  >
                    <option value="mansion_high">マンション（中・高層階）</option>
                    <option value="mansion_low">マンション・アパート（1〜2階）</option>
                    <option value="house">戸建て住宅</option>
                  </select>
                </label>
              </div>

              <div className="prep-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={hasInfant}
                    onChange={(e) => setHasInfant(e.target.checked)}
                  />
                  乳幼児がいる
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={hasSenior}
                    onChange={(e) => setHasSenior(e.target.checked)}
                  />
                  高齢者・常備薬が必要
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={hasPet}
                    onChange={(e) => setHasPet(e.target.checked)}
                  />
                  ペットと暮らしている
                </label>
              </div>

              <div className="prep-result-grid">
                <div className="prep-result-box">
                  <span>飲料水（3L/人/日）</span>
                  <strong>{waterLiters} L</strong>
                  <small>2Lペットボトル 約{Math.ceil(waterLiters / 2)}本</small>
                </div>
                <div className="prep-result-box is-emphasis">
                  <span>携帯トイレ（5回/人/日）</span>
                  <strong>{toiletUses} 回分</strong>
                  <small>品川区配布の携帯トイレに追加備蓄を</small>
                </div>
                <div className="prep-result-box">
                  <span>食料（3食/人/日）</span>
                  <strong>{meals} 食分</strong>
                  <small>ローリングストック（日常備蓄）推奨</small>
                </div>
                <div className="prep-result-box">
                  <span>カセットボンベ目安</span>
                  <strong>{gasCanisters} 本</strong>
                  <small>カセットコンロ・モバイルバッテリー併用</small>
                </div>
              </div>

              {housing !== 'house' && (
                <div className="prep-warning-box">
                  <strong>【重要】集合住宅・マンション特有の注意点（東京都・品川区指針）</strong>
                  <ul>
                    <li>
                      <strong>地震直後は水が出てもトイレを流さない</strong>：建物内の排水管が破損している場合、下層階へ汚水が逆流・噴出するおそれがあります。管理組合の安全確認まで必ず携帯トイレを使用してください。
                    </li>
                    {housing === 'mansion_high' && (
                      <li>
                        <strong>エレベーター停止に備える</strong>：停電・安全装置作動で数日停止する可能性があります。階段での給水運搬用の給水袋・リュックと、自宅内での在宅避難備蓄が不可欠です。
                      </li>
                    )}
                    {housing === 'mansion_low' && (
                      <li>
                        <strong>1〜2階は浸水リスクに注意</strong>：河川洪水・高潮・内水氾濫の想定がある地域では、上層階への垂直避難や早めの立退き避難をご検討ください。
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {(hasInfant || hasSenior || hasPet) && (
                <div className="prep-extra-box">
                  <strong>ご家庭に合わせた追加備蓄チェック</strong>
                  <ul>
                    {hasInfant && (
                      <li>乳幼児：液体ミルク・紙おむつ・おしりふき・母子手帳のコピー</li>
                    )}
                    {hasSenior && (
                      <li>高齢者・持病：お薬手帳のコピー・常備薬（1週間分）・予備眼鏡・補聴器電池</li>
                    )}
                    {hasPet && (
                      <li>ペット：ペットフード＆水（5〜7日分）・キャリーケース・リード・予防接種証明（品川区避難所の同行避難ルールを事前確認）</li>
                    )}
                  </ul>
                </div>
              )}

              {official && official.bousaiGoods.length > 0 && (
                <div className="prep-official-list">
                  <h4>品川区「防災用品販売あっせん」公式品目（CC BY 4.0 CSV）</h4>
                  <div className="prep-goods-grid">
                    {official.bousaiGoods.map((g, i) => (
                      <div key={`${g.item}-${i}`} className="prep-goods-item">
                        <span>{g.item}</span>
                        <strong>{g.price}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="prep-section">
              <div className="prep-realtime-banner">
                <div>
                  <strong>
                    <Droplets size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    目黒川・立会川・東京湾のリアルタイム水位・雨量
                  </strong>
                  <p>
                    豪雨・台風時は東京都建設局「水防災総合情報システム」で最新水位を確認してください。
                  </p>
                </div>
                <a
                  href="https://www.kasen-suibo.metro.tokyo.lg.jp/im/uryosuii/tsim0102g.html"
                  target="_blank"
                  rel="noreferrer"
                  className="prep-ext-btn"
                >
                  東京都 河川水位を見る <ExternalLink size={12} />
                </a>
              </div>

              {official && official.alertLevels.length > 0 && (
                <>
                  <h4 className="prep-subheading">
                    品川区 警戒レベルと取るべき避難行動（公式CSV）
                  </h4>
                  <div className="prep-table-wrap">
                    <table className="prep-table">
                      <thead>
                        <tr>
                          <th>警戒レベル</th>
                          <th>避難情報等</th>
                          <th>住民が取るべき行動</th>
                          <th>発令元</th>
                        </tr>
                      </thead>
                      <tbody>
                        {official.alertLevels.map((lv, idx) => (
                          <tr key={`${lv.level}-${idx}`}>
                            <td>
                              <strong>{lv.level}</strong>
                            </td>
                            <td>{lv.info}</td>
                            <td>{lv.action}</td>
                            <td>{lv.issuer}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {official && official.evacuationCriteria.length > 0 && (
                <>
                  <h4 className="prep-subheading">
                    品川区 風水害における避難情報の発令基準（公式CSV）
                  </h4>
                  <div className="prep-criteria-list">
                    {official.evacuationCriteria.map((c, idx) => (
                      <div key={idx} className="prep-criteria-card">
                        <div className="prep-criteria-head">
                          <span className="support-badge is-ward">
                            {c.hazardType || '風水害'}
                          </span>
                          <strong>
                            {c.level} {c.infoType}
                          </strong>
                        </div>
                        <p className="prep-criteria-body">
                          <strong>発令基準：</strong>
                          {c.criteria}
                        </p>
                        {c.residentAction && (
                          <p className="prep-criteria-action">
                            <strong>行動目安：</strong>
                            {c.residentAction}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'timeline' && (
            <div className="prep-section">
              <div className="prep-realtime-banner">
                <div>
                  <strong>わが家の風水害マイ・タイムライン（避難行動計画）</strong>
                  <p>
                    台風・豪雨に備えて、警戒レベルごとの家族の行動を事前にメモし、A4印刷して冷蔵庫等に貼っておけます。
                  </p>
                </div>
                <button
                  type="button"
                  className="prep-ext-btn"
                  onClick={() => window.print()}
                >
                  <Printer size={13} /> A4で印刷 / PDF保存
                </button>
              </div>

              <div className="prep-form-grid">
                <label className="prep-field">
                  <span>お住まいの地域・町丁目</span>
                  <input
                    type="text"
                    className="prep-text-input"
                    value={tlArea}
                    onChange={(e) => setTlArea(e.target.value)}
                    placeholder="例：大井一丁目・マンション5階"
                  />
                </label>
                <label className="prep-field">
                  <span>わが家の避難先（避難所／親戚宅等）</span>
                  <input
                    type="text"
                    className="prep-text-input"
                    value={tlShelter}
                    onChange={(e) => setTlShelter(e.target.value)}
                    placeholder="例：山中小学校（または上層階へ垂直避難）"
                  />
                </label>
                <label className="prep-field">
                  <span>家族の連絡方法・集合場所</span>
                  <input
                    type="text"
                    className="prep-text-input"
                    value={tlContact}
                    onChange={(e) => setTlContact(e.target.value)}
                    placeholder="例：災害用伝言ダイヤル171 / LINE"
                  />
                </label>
              </div>

              <label className="prep-field">
                <span>持病薬・ペット・高齢者などの配慮メモ</span>
                <input
                  type="text"
                  className="prep-text-input"
                  value={tlNote}
                  onChange={(e) => setTlNote(e.target.value)}
                  placeholder="例：常備薬1週間分・携帯トイレ・モバイルバッテリーを最優先"
                />
              </label>

              <div className="prep-table-wrap">
                <table className="prep-table">
                  <thead>
                    <tr>
                      <th>タイミング（警戒レベル）</th>
                      <th>わが家の行動計画</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <strong>台風接近 2〜3日前</strong>
                        <br />
                        （警戒レベル1〜2）
                      </td>
                      <td>
                        ・ハザードマップと避難先（{tlShelter || '未入力'}）を再確認
                        <br />
                        ・ベランダの飛来物片付け、スマホ・モバイルバッテリー満充電、浴槽に生活用水を貯める
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>警戒レベル3</strong>
                        <br />
                        （高齢者等避難）
                      </td>
                      <td>
                        ・高齢者・乳幼児・移動に時間がかかる家族は避難開始
                        <br />
                        ・非常持ち出し袋（{tlNote || '常備薬・飲料水・携帯トイレ等'}）を玄関へ準備、目黒川・立会川の水位を確認
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>警戒レベル4</strong>
                        <br />
                        （避難指示）
                      </td>
                      <td>
                        ・危険な場所から全員避難（{tlShelter || '指定避難所または安全な上層階'}へ移動）
                        <br />
                        ・家族へ連絡（{tlContact || '171 / 家族グループ'}）
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>警戒レベル5</strong>
                        <br />
                        （緊急安全確保）
                      </td>
                      <td>
                        ・すでに災害発生・切迫。屋外移動が危険な場合は建物2階以上・崖と反対側の部屋で直ちに命を守る行動をとる
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'supports' && (
            <div className="prep-section">
              <p className="modal-intro">
                自宅やマンションの防災対策に活用できる、品川区および東京都の主な公式助成・支援制度です（最新要件・申請方法は各公式ページをご確認ください）。
              </p>

              <div className="diagnosis-support-list">
                <div className="diagnosis-support-card">
                  <div className="support-card-top">
                    <span className="support-badge is-ward">品川区</span>
                    <a
                      href="https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html"
                      target="_blank"
                      rel="noreferrer"
                      className="support-link"
                    >
                      品川区防災ポータル <ExternalLink size={11} />
                    </a>
                  </div>
                  <strong className="support-title">
                    感震ブレーカー設置費補助（区内全域の既設住宅）
                  </strong>
                  <p className="support-summary">
                    地震時の通電火災を防ぐ感震ブレーカーの設置費用を補助。分電盤タイプは費用の5/6（上限8万円・高齢者等世帯は7/8・上限10万円）、コンセントタイプは全額（上限3万円）。
                  </p>
                </div>

                <div className="diagnosis-support-card">
                  <div className="support-card-top">
                    <span className="support-badge is-metro">品川区×東京都</span>
                    <a
                      href="https://www.city.shinagawa.tokyo.jp/PC/kankyo/kankyo-toshikeikaku/kankyo-toshikeikaku-funenka/index.html"
                      target="_blank"
                      rel="noreferrer"
                      className="support-link"
                    >
                      不燃化特区案内 <ExternalLink size={11} />
                    </a>
                  </div>
                  <strong className="support-title">
                    不燃化特区支援制度（木造住宅密集地域対策）
                  </strong>
                  <p className="support-summary">
                    重点整備地域における老朽建築物の除却・不燃化建替え費用の助成、専門家派遣、固定資産税・都市計画税の減免等を実施。
                  </p>
                </div>

                <div className="diagnosis-support-card">
                  <div className="support-card-top">
                    <span className="support-badge is-metro">東京都×品川区</span>
                    <a
                      href="https://www.bousai.metro.tokyo.lg.jp/"
                      target="_blank"
                      rel="noreferrer"
                      className="support-link"
                    >
                      東京都防災ホームページ <ExternalLink size={11} />
                    </a>
                  </div>
                  <strong className="support-title">
                    東京とどまるマンション ＆ 品川区マンション防災伴走支援
                  </strong>
                  <p className="support-summary">
                    東京都による管理組合の防災資器材備蓄支援（とどまるマンション）と、品川区の「しながわ防災学校（マンションコース）」・専門家伴走支援を活用できます。
                  </p>
                </div>

                <div className="diagnosis-support-card">
                  <div className="support-card-top">
                    <span className="support-badge is-ward">品川区</span>
                    <a
                      href="https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html"
                      target="_blank"
                      rel="noreferrer"
                      className="support-link"
                    >
                      詳細を見る <ExternalLink size={11} />
                    </a>
                  </div>
                  <strong className="support-title">
                    携帯トイレ配布 ＆ 防災用品販売あっせん
                  </strong>
                  <p className="support-summary">
                    断水時のトイレ確保に向けた携帯トイレ配布のほか、家具転倒防止器具・簡易感震ブレーカー等を区があっせん価格で提供しています。
                  </p>
                </div>
              </div>

              {official?.seismicSubsidies && official.seismicSubsidies.length > 0 && (
                <div className="prep-official-list">
                  <h4>品川区「耐震化支援事業一覧」公式データ（CC BY 4.0 CSV）</h4>
                  <div className="prep-criteria-list">
                    {official.seismicSubsidies.map((s, idx) => (
                      <div key={idx} className="prep-criteria-card">
                        <p className="prep-criteria-body">{s.summary}</p>
                        {s.docs && (
                          <p className="prep-criteria-action">
                            <strong>関連書類：</strong>
                            {s.docs}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
