import { ChevronDown, ChevronUp, List } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LayerRuntimeState } from '../../core/types';

interface MiniLegendProps {
  states: LayerRuntimeState[];
}

/**
 * 現在表示中（enabled）のハザードレイヤーの凡例だけを集約して
 * 地図を見ながらサッと確認できる折りたたみ式ミニ凡例ウィジェット
 */
export function MiniLegend({ states }: MiniLegendProps) {
  const [open, setOpen] = useState(false);

  const activeLegendLayers = useMemo(
    () =>
      states.filter(
        (s) => s.enabled && s.layer.legend && s.layer.legend.length > 0
      ),
    [states]
  );

  if (activeLegendLayers.length === 0) return null;

  return (
    <div className={`mini-legend-wrap ${open ? 'is-open' : ''}`}>
      {open && (
        <div className="mini-legend-popover" role="region" aria-label="表示中レイヤーの凡例">
          <div className="mini-legend-header">
            <span>表示中の凡例 ({activeLegendLayers.length})</span>
            <button
              type="button"
              className="mini-legend-close"
              onClick={() => setOpen(false)}
              aria-label="凡例を閉じる"
            >
              <ChevronDown size={15} />
            </button>
          </div>
          <div className="mini-legend-body">
            {activeLegendLayers.map((st) => (
              <div key={st.id} className="mini-legend-group">
                <div className="mini-legend-layer-name">{st.layer.name}</div>
                <div className="mini-legend-items">
                  {st.layer.legend!.map((item, idx) => (
                    <div key={`${item.label}-${idx}`} className="mini-legend-item">
                      <span
                        className="legend-swatch"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        className={`mini-legend-toggle ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title="表示中レイヤーの凡例を表示／非表示"
      >
        <List size={14} />
        <span>凡例 ({activeLegendLayers.length})</span>
        {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>
    </div>
  );
}
