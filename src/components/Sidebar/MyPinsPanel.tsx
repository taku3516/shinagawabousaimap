import {
  Crosshair,
  Edit3,
  Eye,
  EyeOff,
  Footprints,
  MapPin,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_PIN_TAGS,
  PIN_COLOR_OPTIONS,
  isPinEffectivelyVisible,
  type PinVisibilityPrefs,
  type UserPin,
} from '../../core/userPins';

export interface PendingPinCoords {
  longitude: number;
  latitude: number;
}

interface MyPinsPanelProps {
  pins: UserPin[];
  visibilityPrefs: PinVisibilityPrefs;
  isPinPlacementMode: boolean;
  pendingCoords: PendingPinCoords | null;
  onTogglePlacementMode: (next: boolean) => void;
  onCancelPending: () => void;
  onSavePin: (pin: Omit<UserPin, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeletePin: (id: string) => void;
  onTogglePinVisible: (id: string) => void;
  onSetManyPinsVisible: (ids: string[], visible: boolean) => void;
  onToggleTagVisible: (tag: string) => void;
  onToggleGlobalVisible: () => void;
  onFocusPin: (pin: UserPin) => void;
  onGroundViewPin: (pin: UserPin) => void;
}

export function MyPinsPanel({
  pins,
  visibilityPrefs,
  isPinPlacementMode,
  pendingCoords,
  onTogglePlacementMode,
  onCancelPending,
  onSavePin,
  onDeletePin,
  onTogglePinVisible,
  onSetManyPinsVisible,
  onToggleTagVisible,
  onToggleGlobalVisible,
  onFocusPin,
  onGroundViewPin,
}: MyPinsPanelProps) {
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [editingPin, setEditingPin] = useState<UserPin | null>(null);

  // フォーム状態
  const [name, setName] = useState('');
  const [tags, setTags] = useState<string[]>(['自宅']);
  const [customTagInput, setCustomTagInput] = useState('');
  const [color, setColor] = useState<string>(PIN_COLOR_OPTIONS[0].value);
  const [note, setNote] = useState('');
  const [visible, setVisible] = useState(true);

  // 全ピンからユニークなタグ一覧を抽出
  const allUsedTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of pins) {
      for (const t of p.tags) set.add(t);
    }
    return Array.from(set);
  }, [pins]);

  const filteredPins = useMemo(() => {
    if (selectedTag === 'all') return pins;
    return pins.filter((p) => p.tags.includes(selectedTag));
  }, [pins, selectedTag]);

  const filteredPinIds = useMemo(
    () => filteredPins.map((p) => p.id),
    [filteredPins]
  );

  const effectiveVisibleCount = useMemo(
    () =>
      pins.filter((p) => isPinEffectivelyVisible(p, visibilityPrefs)).length,
    [pins, visibilityPrefs]
  );

  const allFilteredPinVisible =
    filteredPins.length > 0 && filteredPins.every((p) => p.visible !== false);
  const allFilteredPinHidden =
    filteredPins.length === 0 || filteredPins.every((p) => p.visible === false);

  const showForm = Boolean(pendingCoords || editingPin);

  const startEdit = (pin: UserPin) => {
    onCancelPending();
    setEditingPin(pin);
    setName(pin.name);
    setTags(pin.tags.length > 0 ? [...pin.tags] : []);
    setColor(pin.color);
    setNote(pin.note);
    setVisible(pin.visible !== false);
    setCustomTagInput('');
  };

  const resetForm = () => {
    setEditingPin(null);
    onCancelPending();
    setName('');
    setTags(['自宅']);
    setColor(PIN_COLOR_OPTIONS[0].value);
    setNote('');
    setVisible(true);
    setCustomTagInput('');
  };

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = () => {
    const trimmed = customTagInput.trim();
    if (!trimmed) return;
    if (!tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
    }
    setCustomTagInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetLon = editingPin?.longitude ?? pendingCoords?.longitude;
    const targetLat = editingPin?.latitude ?? pendingCoords?.latitude;
    if (targetLon === undefined || targetLat === undefined) return;

    const finalName = name.trim() || (tags[0] ? `${tags[0]}のピン` : 'マイピン');
    onSavePin(
      {
        name: finalName,
        tags,
        color,
        note: note.trim(),
        longitude: targetLon,
        latitude: targetLat,
        visible,
      },
      editingPin?.id
    );
    resetForm();
  };

  return (
    <div className="mypins-panel">
      <div className="mypins-toolbar">
        <button
          type="button"
          className={`pin-mode-btn ${isPinPlacementMode ? 'is-active' : ''}`}
          onClick={() => {
            setEditingPin(null);
            onTogglePlacementMode(!isPinPlacementMode);
          }}
        >
          <Crosshair size={15} />
          <span>
            {isPinPlacementMode
              ? '地図をクリックして配置中（解除）'
              : '地図をクリックしてピンを追加'}
          </span>
        </button>
      </div>

      {isPinPlacementMode && !showForm && (
        <div className="pin-mode-banner">
          3Dマップ上の自宅・勤務先などの場所をクリックしてください。
        </div>
      )}

      {showForm && (
        <form className="pin-form" onSubmit={handleSubmit}>
          <div className="pin-form-header">
            <span>{editingPin ? 'マイピンを編集' : '新しいマイピンを登録'}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={resetForm}
              aria-label="キャンセル"
            >
              <X size={14} />
            </button>
          </div>

          <div className="pin-form-coords">
            位置: 緯度 {(editingPin?.latitude ?? pendingCoords!.latitude).toFixed(5)} / 経度{' '}
            {(editingPin?.longitude ?? pendingCoords!.longitude).toFixed(5)}
          </div>

          <label className="pin-field">
            <span>名称</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例: 自宅、品川オフィス、実家"
              autoFocus
            />
          </label>

          <div className="pin-field">
            <span>タグ（複数選択・追加可）</span>
            <div className="tag-chip-grid">
              {DEFAULT_PIN_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`tag-chip ${tags.includes(t) ? 'is-selected' : ''}`}
                  onClick={() => toggleTag(t)}
                >
                  {t}
                </button>
              ))}
              {tags
                .filter(
                  (t) =>
                    !(DEFAULT_PIN_TAGS as readonly string[]).includes(t)
                )
                .map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="tag-chip is-selected"
                    onClick={() => toggleTag(t)}
                  >
                    {t} ×
                  </button>
                ))}
            </div>
            <div className="custom-tag-row">
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                placeholder="自由タグを追加（例: 避難集合）"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTag();
                  }
                }}
              />
              <button
                type="button"
                className="custom-tag-add-btn"
                onClick={addCustomTag}
              >
                <Plus size={13} />
                追加
              </button>
            </div>
          </div>

          <div className="pin-field">
            <span>ピンカラー</span>
            <div className="color-swatch-row">
              {PIN_COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`color-swatch-btn ${color === c.value ? 'is-selected' : ''}`}
                  style={{ backgroundColor: c.value }}
                  title={c.label}
                  onClick={() => setColor(c.value)}
                />
              ))}
            </div>
          </div>

          <label className="pin-field">
            <span>メモ（任意）</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例: 非常持ち出し袋は玄関左"
            />
          </label>

          <label className="pin-visible-checkbox">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
            />
            <span>地図に常時表示する</span>
          </label>

          <div className="pin-form-actions">
            <button type="submit" className="pin-save-btn">
              {editingPin ? '更新する' : 'ピンを保存'}
            </button>
            <button
              type="button"
              className="pin-cancel-btn"
              onClick={resetForm}
            >
              キャンセル
            </button>
          </div>
        </form>
      )}

      {pins.length > 0 && (
        <div className="pin-visibility-controls" aria-label="マイピン表示制御">
          <button
            type="button"
            className={`pin-master-toggle-btn ${
              visibilityPrefs.globalVisible ? 'is-on' : 'is-off'
            }`}
            onClick={onToggleGlobalVisible}
            title="個別の表示設定を保ったまま、マップ上の全マイピンを一括で表示／一時非表示にします"
          >
            {visibilityPrefs.globalVisible ? (
              <>
                <Eye size={13} />
                <span>
                  全ピン表示中 ({effectiveVisibleCount}/{pins.length}) ・ 一時非表示にする
                </span>
              </>
            ) : (
              <>
                <EyeOff size={13} />
                <span>全ピン一時非表示中 ・ 表示を再開する</span>
              </>
            )}
          </button>

          <div className="bulk-action-group">
            <button
              type="button"
              className="bulk-action-btn"
              disabled={allFilteredPinVisible || filteredPinIds.length === 0}
              onClick={() => onSetManyPinsVisible(filteredPinIds, true)}
              title={`表示中の ${filteredPinIds.length} 件のピンをすべて常時表示に設定`}
            >
              <Eye size={12} />
              <span>すべて常時表示</span>
            </button>
            <button
              type="button"
              className="bulk-action-btn"
              disabled={allFilteredPinHidden}
              onClick={() => onSetManyPinsVisible(filteredPinIds, false)}
              title={`表示中の ${filteredPinIds.length} 件のピンをすべて非表示に設定`}
            >
              <EyeOff size={12} />
              <span>すべて常時非表示</span>
            </button>
          </div>
        </div>
      )}

      {allUsedTags.length > 0 && (
        <div className="pin-tag-section">
          <div className="pin-tag-section-hint">
            タグ別（クリックで絞込 / 目のアイコンでタグ毎の表示切替）
          </div>
          <div className="category-tabs pin-tag-tabs">
            <button
              type="button"
              className={`cat-tab ${selectedTag === 'all' ? 'is-active' : ''}`}
              onClick={() => setSelectedTag('all')}
            >
              すべて ({pins.length})
            </button>
            {allUsedTags.map((tag) => {
              const isTagHidden = visibilityPrefs.hiddenTags.includes(tag);
              return (
                <div
                  key={tag}
                  className={`pin-tag-filter-pill ${
                    selectedTag === tag ? 'is-active' : ''
                  } ${isTagHidden ? 'is-tag-hidden' : ''}`}
                >
                  <button
                    type="button"
                    className="pin-tag-pill-label"
                    onClick={() => setSelectedTag(tag)}
                    title={`「${tag}」タグで一覧を絞り込む`}
                  >
                    <Tag size={10} />
                    <span>{tag}</span>
                  </button>
                  <button
                    type="button"
                    className="pin-tag-pill-eye"
                    onClick={() => onToggleTagVisible(tag)}
                    title={
                      isTagHidden
                        ? `「${tag}」タグのピンを常時表示に戻す`
                        : `「${tag}」タグのピンを常時非表示にする`
                    }
                    aria-label={
                      isTagHidden
                        ? `${tag}タグを表示`
                        : `${tag}タグを非表示`
                    }
                  >
                    {isTagHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="layer-list">
        {filteredPins.length === 0 ? (
          <div className="empty-state">
            {pins.length === 0
              ? 'マイピンはまだ登録されていません。上のボタンまたは地図クリック時の標高ポップアップから追加できます。'
              : '選択したタグに一致するピンはありません。'}
          </div>
        ) : (
          filteredPins.map((pin) => {
            const pinSelfVisible = pin.visible !== false;
            const hiddenByTag = pin.tags.some((t) =>
              visibilityPrefs.hiddenTags.includes(t)
            );
            const effectivelyVisible = isPinEffectivelyVisible(
              pin,
              visibilityPrefs
            );
            return (
              <div
                key={pin.id}
                className={`pin-list-card ${
                  effectivelyVisible ? '' : 'is-pin-hidden'
                }`}
              >
                <div
                  className="pin-list-main"
                  onClick={() => onFocusPin(pin)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onFocusPin(pin);
                  }}
                >
                  <span
                    className="pin-dot"
                    style={{ backgroundColor: pin.color }}
                  />
                  <div className="pin-list-info">
                    <div className="pin-list-name-row">
                      <span className="pin-list-name">{pin.name}</span>
                      {!effectivelyVisible && (
                        <span className="pin-hidden-badge">
                          {!visibilityPrefs.globalVisible
                            ? '一括非表示'
                            : !pinSelfVisible
                            ? '非表示'
                            : hiddenByTag
                            ? 'タグ非表示'
                            : '非表示'}
                        </span>
                      )}
                    </div>
                    {pin.tags.length > 0 && (
                      <div className="pin-list-tags">
                        {pin.tags.map((t) => (
                          <span
                            key={t}
                            className={`pin-tag-badge ${
                              visibilityPrefs.hiddenTags.includes(t)
                                ? 'is-muted'
                                : ''
                            }`}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    {pin.note && <div className="pin-list-note">{pin.note}</div>}
                  </div>
                </div>
                <div className="pin-list-actions">
                  <button
                    type="button"
                    className={`icon-btn ${
                      pinSelfVisible ? 'is-eye-on' : 'is-eye-off'
                    }`}
                    title={
                      pinSelfVisible
                        ? 'このピンを常時非表示にする'
                        : 'このピンを常時表示にする'
                    }
                    aria-label={
                      pinSelfVisible
                        ? `${pin.name}を非表示`
                        : `${pin.name}を表示`
                    }
                    onClick={() => onTogglePinVisible(pin.id)}
                  >
                    {pinSelfVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="この場所へカメラ移動"
                    onClick={() => onFocusPin(pin)}
                  >
                    <MapPin size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="地上視点（歩行目線）でみる"
                    onClick={() => onGroundViewPin(pin)}
                  >
                    <Footprints size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="編集"
                    onClick={() => startEdit(pin)}
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="削除"
                    onClick={() => onDeletePin(pin.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
