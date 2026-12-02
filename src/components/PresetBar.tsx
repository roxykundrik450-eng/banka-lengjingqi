import { Sparkles } from 'lucide-react';
import { PRESET_SCENARIOS } from '../data/presets';
import type { PresetScenario } from '../types';

interface PresetBarProps {
  activePresetKey: string | null;
  onSelectPreset: (preset: PresetScenario) => void;
}

export function PresetBar({ activePresetKey, onSelectPreset }: PresetBarProps) {
  return (
    <section
      aria-label="一键体验真实场景"
      className="px-4 pt-2.5 pb-1.5 w-full overflow-hidden"
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
          <h2 className="text-[12px] font-bold tracking-wide text-zinc-700 truncate">
            一键体验真实场景（秒出体检单）
          </h2>
        </div>
        <span className="text-[10.5px] font-mono text-zinc-500 shrink-0">
          左滑 3 案例 →
        </span>
      </div>

      {/* 出血横向 snap 速测条 + 右侧渐隐遮罩 */}
      <div className="relative -mx-4">
        <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 px-4">
          {PRESET_SCENARIOS.map((preset, idx) => {
            const isActive = activePresetKey === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`snap-start shrink-0 w-[236px] min-h-[54px] text-left px-3 py-2 rounded-xl border transition active:scale-[0.98] flex items-center gap-2.5 ${
                  isActive
                    ? 'bg-[#18181B] text-white border-[#18181B] shadow-sm'
                    : 'bg-white text-[#18181B] border-zinc-200/90 hover:border-zinc-400 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                }`}
              >
                <span className="text-xl leading-none shrink-0" aria-hidden="true">
                  {preset.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-bold leading-snug truncate flex items-center gap-1">
                    <span className="truncate">{preset.shortTitle}</span>
                    {idx === 0 && !isActive && (
                      <span className="shrink-0 text-[9px] font-bold px-1 py-0.2 rounded bg-amber-100 text-[#D97706]">
                        推荐
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[11px] leading-snug truncate tabular-nums mt-0.5 ${
                      isActive ? 'text-zinc-300' : 'text-zinc-500'
                    }`}
                  >
                    {preset.offerLine}
                  </div>
                </div>
              </button>
            );
          })}
          <div className="w-2 shrink-0" aria-hidden="true" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 bottom-1 w-6 bg-gradient-to-l from-[#FAF8F4] to-transparent"
        />
      </div>
    </section>
  );
}
