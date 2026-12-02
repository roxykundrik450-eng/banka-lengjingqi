import { Check, Loader2 } from 'lucide-react';

interface AnalyzingStepperProps {
  currentStep: number;
}

const STEPS = [
  'Perception · 提取方案数值与约束条款…',
  'Tool: MathEngine · 推演真折扣与尾数陷阱…',
  'Tool: ClauseAuditor · 否定感知审计小字风险…',
  'Policy · 生成收银台反击策略与婉拒嘴替…',
];

export function AnalyzingStepper({ currentStep }: AnalyzingStepperProps) {
  return (
    <section aria-live="polite" className="px-4 py-2">
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[12px] font-bold tracking-wider uppercase text-zinc-500">
            神经符号双核冷静体检中
          </span>
          <span className="text-[12px] font-mono font-bold tabular-nums text-[#18181B]">
            {Math.min(currentStep + 1, STEPS.length)} / {STEPS.length}
          </span>
        </div>

        <ul className="space-y-2">
          {STEPS.map((label, idx) => {
            const done = idx < currentStep;
            const active = idx === currentStep;
            return (
              <li
                key={label}
                className={`flex items-center gap-2.5 text-[12.5px] transition-opacity ${
                  idx > currentStep ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    done
                      ? 'bg-[#059669] text-white'
                      : active
                        ? 'bg-[#18181B] text-white'
                        : 'bg-zinc-100 text-zinc-400'
                  }`}
                >
                  {done ? (
                    <Check className="w-3 h-3" />
                  ) : active ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <span className="text-[10px] font-mono">{idx + 1}</span>
                  )}
                </span>
                <span
                  className={
                    active
                      ? 'font-bold text-[#18181B]'
                      : done
                        ? 'text-zinc-600'
                        : 'text-zinc-400'
                  }
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
