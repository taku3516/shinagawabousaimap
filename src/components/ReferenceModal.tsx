import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { OFFICIAL_REFERENCES } from '../config/appConfig';

interface ReferenceModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReferenceModal({ open, onClose }: ReferenceModalProps) {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="公式防災情報とデータ出典"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <ShieldCheck size={20} className="modal-icon" />
            <h2>公式防災情報・オープンデータ出典</h2>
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

        <p className="modal-lead">
          本アプリは、国土交通省 Project PLATEAU（2025年度版 品川区3D都市モデル）および国土地理院ハザードマップポータルサイトの公開オープンデータを活用しています。実際の避難行動にあたっては、必ず品川区・東京都の公式最新情報をご確認ください。
        </p>

        <div className="reliability-guide">
          <div className="reliability-guide-title">データ信頼性バッジの区分</div>
          <div className="reliability-guide-row">
            <span className="reliability-badge is-verified">公式実データ</span>
            <span>自治体・国土地理院・PLATEAU等が配信する公式データを直接読込</span>
          </div>
          <div className="reliability-guide-row">
            <span className="reliability-badge is-estimated">参考・推定値</span>
            <span>公式調査資料・地形区分をもとに作成した参考エリアやシミュレーション</span>
          </div>
          <div className="reliability-guide-row">
            <span className="reliability-badge is-mock">仮モック</span>
            <span>開発・検証用の仮データ（将来の公式データ差し替え前提）</span>
          </div>
        </div>

        <ul className="ref-list">
          {OFFICIAL_REFERENCES.map((ref) => (
            <li key={ref.url} className="ref-item">
              <a href={ref.url} target="_blank" rel="noopener noreferrer">
                <span className="ref-title">
                  {ref.title}
                  <ExternalLink size={13} />
                </span>
                <span className="ref-note">{ref.note}</span>
              </a>
            </li>
          ))}
        </ul>

        <div className="modal-footer">
          <span>操作ヒント: 左ドラッグ=移動 / 右ドラッグまたはCtrl+ドラッグ=3D回転・チルト / ホイール=拡大縮小 / 地物クリック=属性表示</span>
        </div>
      </div>
    </div>
  );
}
