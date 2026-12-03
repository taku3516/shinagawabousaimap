import {
  Briefcase,
  GraduationCap,
  Home,
  Loader2,
  MapPin,
  Printer,
  Route,
  Users,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  loadReunionDatasets,
  SHINAGAWA_WORKPLACE_PRESETS,
  simulateFamilyReunion,
  type FamilyReunionPlan,
} from '../core/familyReunionService';

interface FamilyReunionPanelProps {
  initialTownName?: string | null;
  onFocusLocation?: (longitude: number, latitude: number) => void;
}

export function FamilyReunionPanel({
  initialTownName,
  onFocusLocation,
}: FamilyReunionPanelProps) {
  const [townOptions, setTownOptions] = useState<string[]>([]);
  const [homeTown, setHomeTown] = useState<string>(initialTownName || '大井一丁目');
  const [workIdx, setWorkIdx] = useState<number>(0);
  const [contactRule, setContactRule] = useState(
    '災害用伝言ダイヤル171（自宅電話番号）／家族LINEグループ'
  );
  const [plan, setPlan] = useState<FamilyReunionPlan | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void loadReunionDatasets().then((ds) => {
      if (!active) return;
      const names = ds.towns.map((t) => t.name);
      setTownOptions(names);
      if (initialTownName && names.includes(initialTownName)) {
        setHomeTown(initialTownName);
      } else if (names.length > 0 && !names.includes(homeTown)) {
        setHomeTown(names[0]);
      }
    });
    return () => {
      active = false;
    };
  }, [initialTownName]);

  useEffect(() => {
    if (!homeTown) return;
    let active = true;
    setLoading(true);
    void simulateFamilyReunion(
      homeTown,
      SHINAGAWA_WORKPLACE_PRESETS[workIdx] ?? SHINAGAWA_WORKPLACE_PRESETS[0]
    ).then((res) => {
      if (!active) return;
      setPlan(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [homeTown, workIdx]);

  return (
    <div className="prep-section">
      <p className="modal-intro">
        平日の昼間に首都直下地震が発生した場合を想定し、<strong>自宅（町丁目）・職場・子どもの学校（公式通学区域）</strong>が離れた状態からの合流フローを品川区・東京都の公式データで自動生成します。
      </p>

      <div className="prep-form-grid">
        <label className="prep-field">
          <span>① 自宅の町丁目（品川区）</span>
          <select
            value={homeTown}
            onChange={(e) => setHomeTown(e.target.value)}
          >
            {townOptions.map((t) => (
              <option key={t} value={t}>
                品川区 {t}
              </option>
            ))}
          </select>
        </label>

        <label className="prep-field">
          <span>② 親・家族の職場／通勤拠点</span>
          <select
            value={workIdx}
            onChange={(e) => setWorkIdx(Number(e.target.value))}
          >
            {SHINAGAWA_WORKPLACE_PRESETS.map((w, idx) => (
              <option key={w.label} value={idx}>
                {w.label}
              </option>
            ))}
          </select>
        </label>

        <label className="prep-field">
          <span>③ 安否確認の約束</span>
          <input
            type="text"
            className="prep-text-input"
            value={contactRule}
            onChange={(e) => setContactRule(e.target.value)}
          />
        </label>
      </div>

      {loading || !plan ? (
        <div className="diagnosis-loading">
          <Loader2 size={16} className="spin-icon" />
          <span>公式データから合流ルートと最寄り支援拠点を解析中...</span>
        </div>
      ) : (
        <div className="reunion-result-wrap">
          <div className="reunion-summary-banner">
            <div>
              <strong>
                <Route size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                職場 ↔ 自宅（品川区 {plan.homeTown}）：直線 約
                {(plan.distanceHomeToWorkMeters / 1000).toFixed(2)}km（災害時徒歩目安 約
                {plan.estimatedWalkMinutes}分）
              </strong>
              <p>
                {plan.shouldStayAtWorkplaceFirst
                  ? '東京都帰宅困難者対策条例の原則「むやみに移動を開始しない」に基づき、発災直後は職場または一時滞在施設で待機し、安全確認後に徒歩帰宅支援道路で移動してください。'
                  : '比較的近距離ですが、発災直後の落下物・火災・沿道混雑が落ち着くまで安全確認を優先し、徒歩帰宅支援ステーションを活用して合流してください。'}
              </p>
            </div>
            <button
              type="button"
              className="prep-ext-btn"
              onClick={() => window.print()}
            >
              <Printer size={12} /> 印刷・PDF保存
            </button>
          </div>

          <div className="reunion-steps-grid">
            {/* Step 1: 職場側 */}
            <div className="reunion-step-card">
              <div className="reunion-step-head">
                <Briefcase size={14} />
                <span>STEP 1：職場側（待機・帰宅支援）</span>
              </div>
              <ul>
                {plan.nearestTempStay && (
                  <li>
                    <strong>最寄り一時滞在施設：</strong>
                    {plan.nearestTempStay.name}（約{plan.nearestTempStay.distanceMeters}m）
                  </li>
                )}
                {plan.nearestKitakuStation && (
                  <li>
                    <strong>帰宅支援ステーション（水・トイレ・情報）：</strong>
                    {plan.nearestKitakuStation.name}（約
                    {plan.nearestKitakuStation.distanceMeters}m）
                  </li>
                )}
                {plan.nearestWifiNearWork && (
                  <li>
                    <Wifi size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    <strong>公衆FREE Wi-Fi：</strong>
                    {plan.nearestWifiNearWork.name}（約
                    {plan.nearestWifiNearWork.distanceMeters}m）
                  </li>
                )}
              </ul>
            </div>

            {/* Step 2: 子ども・学校側 */}
            <div className="reunion-step-card">
              <div className="reunion-step-head">
                <GraduationCap size={14} />
                <span>STEP 2：子どもの引き渡し先（公式通学区域）</span>
              </div>
              {plan.schoolDistrict ? (
                <ul>
                  <li>
                    <strong>指定小学校：</strong>
                    {plan.schoolDistrict.elementary}
                  </li>
                  <li>
                    <strong>指定中学校：</strong>
                    {plan.schoolDistrict.juniorHigh}
                  </li>
                  <li>
                    震度5弱以上等の引き渡し訓練ルールに従い、保護者の迎えまで学校・園で安全に待機する約束を共有しておきましょう。
                  </li>
                </ul>
              ) : (
                <p className="reunion-note">
                  選択した町丁目の通学区域は品川区公式サイトまたは「地域」タブの町丁目詳細でご確認ください。
                </p>
              )}
            </div>

            {/* Step 3: 家族の最終合流ポイント */}
            <div className="reunion-step-card is-highlight">
              <div className="reunion-step-head">
                <Users size={14} />
                <span>STEP 3：家族の最終合流ポイント</span>
              </div>
              {plan.reunionShelter && (
                <ul>
                  <li>
                    <Home size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    <strong>最寄り区民避難所：</strong>
                    {plan.reunionShelter.name}（自宅から約
                    {plan.reunionShelter.distanceFromHomeMeters}m）
                  </li>
                  {plan.nearestToilet && (
                    <li>
                      <strong>周辺のバリアフリートイレ：</strong>
                      {plan.nearestToilet.name}（約{plan.nearestToilet.distanceMeters}m・
                      {plan.nearestToilet.detail}）
                    </li>
                  )}
                  <li>
                    <strong>安否確認ルール：</strong>
                    {contactRule}
                  </li>
                </ul>
              )}
              {plan.reunionShelter && onFocusLocation && (
                <button
                  type="button"
                  className="ve-link-btn"
                  style={{ marginTop: 8 }}
                  onClick={() =>
                    onFocusLocation(
                      plan.reunionShelter!.longitude,
                      plan.reunionShelter!.latitude
                    )
                  }
                >
                  <MapPin size={12} /> 合流避難所を3Dマップで見る
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
