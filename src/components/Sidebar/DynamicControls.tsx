import type { LayerControl } from '../../core/types';

interface DynamicControlsProps {
  controls: LayerControl[];
  params: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
}

/**
 * 各レイヤーが宣言した `controls` 配列から、スライダー・セレクト・トグルUIを自動生成します。
 * 新しいレイヤーを追加してもUI側のコード修正は不要です。
 */
export function DynamicControls({
  controls,
  params,
  onChange,
}: DynamicControlsProps) {
  if (controls.length === 0) return null;

  return (
    <div className="dynamic-controls">
      {controls.map((ctrl) => {
        if (ctrl.type === 'slider') {
          const val =
            typeof params[ctrl.key] === 'number'
              ? (params[ctrl.key] as number)
              : ctrl.defaultValue;
          return (
            <label key={ctrl.key} className="control-row control-slider">
              <div className="control-header">
                <span className="control-label">{ctrl.label}</span>
                <span className="control-value">
                  {val}
                  {ctrl.unit ?? ''}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={val}
                onChange={(e) => onChange(ctrl.key, Number(e.target.value))}
              />
            </label>
          );
        }

        if (ctrl.type === 'select') {
          const val =
            typeof params[ctrl.key] === 'string'
              ? (params[ctrl.key] as string)
              : ctrl.defaultValue;
          return (
            <label key={ctrl.key} className="control-row control-select">
              <span className="control-label">{ctrl.label}</span>
              <select
                value={val}
                onChange={(e) => onChange(ctrl.key, e.target.value)}
              >
                {ctrl.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          );
        }

        if (ctrl.type === 'toggle') {
          const checked =
            typeof params[ctrl.key] === 'boolean'
              ? (params[ctrl.key] as boolean)
              : ctrl.defaultValue;
          return (
            <label key={ctrl.key} className="control-row control-toggle">
              <span className="control-label">{ctrl.label}</span>
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(ctrl.key, e.target.checked)}
              />
            </label>
          );
        }

        return null;
      })}
    </div>
  );
}
