import {
  AlertTriangle,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Droplets,
  ExternalLink,
  Landmark,
  Printer,
  Route,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DATA_SOURCES } from '../config/dataSources';
import { RubyText, useI18n } from '../core/i18n';
import { FamilyReunionPanel } from './FamilyReunionPanel';
import {
  SubsidyMatcherPanel,
  type SubsidyMatchContext,
} from './SubsidyMatcherPanel';

export type PreparednessModalTab =
  | 'stockpile'
  | 'alerts'
  | 'reunion'
  | 'timeline'
  | 'supports';

interface PreparednessModalProps {
  open: boolean;
  initialTab?: PreparednessModalTab;
  subsidyContext?: SubsidyMatchContext;
  onFocusLocation?: (longitude: number, latitude: number) => void;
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
  consolationMoney?: Array<{
    disasterType: string;
    damageKind: string;
    degree: string;
    scale: string;
    household: string;
    amount: string;
  }>;
  consolationMoneySource?: {
    title: string;
    url: string;
  };
}

interface WaterCameraItem {
  name: string;
  area: string;
  videoUrl: string;
  kind: 'river' | 'sea';
}

let cachedData: OfficialPreparednessData | null = null;
let cachedCameras: WaterCameraItem[] | null = null;

export function PreparednessModal({
  open,
  initialTab = 'stockpile',
  subsidyContext,
  onFocusLocation,
  onClose,
}: PreparednessModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<PreparednessModalTab>(initialTab);
  const [official, setOfficial] = useState<OfficialPreparednessData | null>(
    () => cachedData
  );
  const [cameras, setCameras] = useState<WaterCameraItem[]>(
    () => cachedCameras ?? []
  );

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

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
    if (!open) return;
    if (!cachedData) {
      fetch(DATA_SOURCES.localBoundaries.preparednessOfficialJson)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: OfficialPreparednessData | null) => {
          if (d) {
            cachedData = d;
            setOfficial(d);
          }
        })
        .catch(() => {});
    }
    if (!cachedCameras) {
      fetch(DATA_SOURCES.localBoundaries.waterCamerasGeoJson)
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            geo: {
              features?: Array<{ properties?: Record<string, unknown> }>;
            } | null
          ) => {
            if (!geo?.features) return;
            const list: WaterCameraItem[] = geo.features
              .map((f) => {
                const p = f.properties ?? {};
                return {
                  name: String(p['名称'] || ''),
                  area: String(p['河川・水域'] || ''),
                  videoUrl: String(p['ライブ映像URL'] || ''),
                  kind: (p['_cameraType'] === 'sea' ? 'sea' : 'river') as
                    | 'river'
                    | 'sea',
                };
              })
              .filter((c) => c.name && c.videoUrl);
            cachedCameras = list;
            setCameras(list);
          }
        )
        .catch(() => {});
    }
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
            <h2>
              <RubyText text={t('prepTitle')} />
            </h2>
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
            <span>
              <RubyText text={t('prepTabStockpile')} />
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'alerts'}
            className={`prep-tab ${tab === 'alerts' ? 'is-active' : ''}`}
            onClick={() => setTab('alerts')}
          >
            <AlertTriangle size={14} />
            <span>
              <RubyText text={t('prepTabAlerts')} />
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'reunion'}
            className={`prep-tab ${tab === 'reunion' ? 'is-active' : ''}`}
            onClick={() => setTab('reunion')}
          >
            <Route size={14} />
            <span>
              <RubyText text={t('prepTabReunion')} />
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'timeline'}
            className={`prep-tab ${tab === 'timeline' ? 'is-active' : ''}`}
            onClick={() => setTab('timeline')}
          >
            <CalendarClock size={14} />
            <span>
              <RubyText text={t('prepTabTimeline')} />
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'supports'}
            className={`prep-tab ${tab === 'supports' ? 'is-active' : ''}`}
            onClick={() => setTab('supports')}
          >
            <Landmark size={14} />
            <span>
              <RubyText text={t('prepTabSupports')} />
            </span>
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
                    豪雨・台風時は東京都建設局「水防災総合情報システム」と公式ライブカメラで最新状況を確認してください。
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

              <div className="prep-realtime-banner" style={{ marginTop: 8 }}>
                <div>
                  <strong>
                    品川区・東京都 過去の浸水実績（平成11年立会川豪雨 2,009棟浸水など）
                  </strong>
                  <p>
                    過去に目黒川・立会川流域や低地で実際に浸水が発生した場所を東京都「水害リスク情報システム」や品川区公式実績で確認できます。
                  </p>
                </div>
                <a
                  href="https://www.suigai-risk.metro.tokyo.lg.jp/"
                  target="_blank"
                  rel="noreferrer"
                  className="prep-ext-btn"
                >
                  東京都 過去浸水実績図 <ExternalLink size={12} />
                </a>
              </div>

              {cameras.length > 0 && (
                <div className="prep-official-list">
                  <h4 className="prep-subheading">
                    <Video size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    東京都公式 河川・水門ライブカメラ（品川区・周辺流域 {cameras.length}基）
                  </h4>
                  <div className="water-camera-grid">
                    {cameras.map((cam, idx) => (
                      <a
                        key={`${cam.name}-${idx}`}
                        href={cam.videoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="water-camera-chip"
                      >
                        <span
                          className={`cam-badge ${cam.kind === 'sea' ? 'is-sea' : 'is-river'}`}
                        >
                          {cam.kind === 'sea' ? '水門・海面' : cam.area || '河川'}
                        </span>
                        <strong className="cam-name">{cam.name}</strong>
                        <span className="cam-action">
                          YouTubeライブ <ExternalLink size={11} />
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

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

          {tab === 'reunion' && (
            <FamilyReunionPanel
              initialTownName={subsidyContext?.townName}
              onFocusLocation={(lon, lat) => {
                onFocusLocation?.(lon, lat);
                onClose();
              }}
            />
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
                自宅・マンションの<strong>発災前の備え（補助金・アドバイザー派遣・要配慮者支援）</strong>から、<strong>万が一被災した後の生活再建（り災証明・品川区見舞金・東京都生活再建支援金）</strong>まで、品川区および東京都の最新公式情報のみを網羅しています（最新要件・受付期間は必ず各公式ページをご確認ください）。
              </p>

              <SubsidyMatcherPanel context={subsidyContext} />

              {/* 被災後の生活再建支援（り災証明・品川区見舞金CSV・東京都生活再建支援制度） */}
              <div className="prep-official-list post-disaster-block">
                <h4>
                  もし被災してしまったら：り災証明 ＆ 生活再建・見舞金（品川区×東京都 公式制度）
                </h4>

                <div className="prep-warning-box" style={{ marginBottom: 12 }}>
                  <strong>【最重要】り災証明書・被災証明書（品川区）を申請する前の鉄則</strong>
                  <ul>
                    <li>
                      公的支援金・見舞金・保険金請求・税減免の基礎となる証明書です（品川区電子申請サービス、または防災課・各地域センター窓口で申請）。
                    </li>
                    <li>
                      <strong>片付けや修理をする前に、必ず被害状況を多方向から写真・動画で記録</strong>してください（建物全景・室内被害・浸水時はメジャー等で浸水深が分かる写真）。
                    </li>
                    <li>
                      品川区は東京三弁護士会と「災害発生時における特別法律相談に関する協定」を締結しており、被災後の法律相談・災害ケースマネジメント体制も整備しています。
                    </li>
                  </ul>
                </div>

                {/* 品川区公式 火災・風水害見舞金 CSV 実データ表 */}
                {official?.consolationMoney && official.consolationMoney.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <h5 className="prep-sub-h5">
                      ① 品川区「小災害見舞金（火災・風水害見舞金）」公式オープンデータ（CC BY 4.0）
                    </h5>
                    <p className="post-disaster-note">
                      災害救助法の適用に至らない小規模な火災・風水害等で住宅や事業所に被害を受けた場合、品川区防災課（電子申請対応）へ申請できます。
                    </p>
                    <div className="prep-table-wrap">
                      <table className="prep-table">
                        <thead>
                          <tr>
                            <th>被害の種類</th>
                            <th>被災の程度</th>
                            <th>世帯区分</th>
                            <th>見舞金額</th>
                          </tr>
                        </thead>
                        <tbody>
                          {official.consolationMoney.map((m, idx) => (
                            <tr key={idx}>
                              <td>
                                <strong>{m.disasterType}</strong>
                                <br />
                                <small>{m.damageKind}</small>
                              </td>
                              <td>
                                {m.degree}
                                {m.scale && m.scale !== '－' ? `（${m.scale}）` : ''}
                              </td>
                              <td>{m.household}</td>
                              <td>
                                <strong>{m.amount}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 東京都 被災者生活再建支援制度（国制度＋都上乗せ・都独自半壊支援） */}
                <div>
                  <h5 className="prep-sub-h5">
                    ② 東京都「被災者生活再建支援制度」（国制度 ＋ 都上乗せ・都独自制度）
                  </h5>
                  <p className="post-disaster-note">
                    東京都では国の支援法に加え、<strong>都独自の上乗せ</strong>および国制度の対象外となる<strong>「半壊」世帯への都独自支給</strong>を実施しています（下表は複数世帯の上限額。<strong>単身世帯は各4分の3</strong>）。
                  </p>
                  <div className="prep-table-wrap">
                    <table className="prep-table">
                      <thead>
                        <tr>
                          <th>住宅の被害程度</th>
                          <th>基礎支援金</th>
                          <th>加算支援金（再建方法別）</th>
                          <th>総支給上限（複数世帯）</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>
                            <strong>全壊</strong>（損害50%以上）
                            <br />
                            <small>国制度＋都上乗せ</small>
                          </td>
                          <td>100万円</td>
                          <td>建設・購入 300万円／補修 200万円／賃貸 150万円</td>
                          <td>
                            <strong>最大 400万円</strong>
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <strong>大規模半壊</strong>（40%以上50%未満）
                            <br />
                            <small>国制度＋都上乗せ</small>
                          </td>
                          <td>50万円</td>
                          <td>建設・購入 250万円／補修 150万円／賃貸 100万円</td>
                          <td>
                            <strong>最大 300万円</strong>
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <strong>中規模半壊</strong>（30%以上40%未満）
                            <br />
                            <small>国制度＋都上乗せ</small>
                          </td>
                          <td>対象外</td>
                          <td>建設・購入 200万円／補修 120万円／賃貸 80万円</td>
                          <td>
                            <strong>最大 200万円</strong>
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <strong>半壊</strong>（20%以上30%未満）
                            <br />
                            <small>東京都独自制度</small>
                          </td>
                          <td>対象外</td>
                          <td>建設・購入 200万円／補修 120万円／賃貸 80万円</td>
                          <td>
                            <strong>最大 200万円</strong>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="post-disaster-links">
                    <a
                      href="https://www.bousai.metro.tokyo.lg.jp/"
                      target="_blank"
                      rel="noreferrer"
                      className="ve-link-ext"
                    >
                      東京都防災ホームページ（被災者生活再建支援） <ExternalLink size={11} />
                    </a>
                    <a
                      href="https://www.city.shinagawa.tokyo.jp/bosai/bosai/index.html"
                      target="_blank"
                      rel="noreferrer"
                      className="ve-link-ext"
                    >
                      品川区公式 防災ポータル（り災証明・見舞金） <ExternalLink size={11} />
                    </a>
                  </div>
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
