import { ChevronDown, ChevronUp, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AnalysisReport, SavedRecord } from '../types';

interface CompareLedgerProps {
  records: SavedRecord[];
  onLoadRecord: (report: AnalysisReport) => void;
  onRemoveRecord: (id: string) => void;
}

export function CompareLedger({
  records,
  onLoadRecord,
  onRemoveRecord,
}: CompareLedgerProps) {
  const [expanded, setExpanded] = useState(records.length >= 2);

  useEffect(() => {
    if (records.length >= 2) {
      setExpanded(true);
    }
  }, [records.length]);

  if (records.length === 0) return null;

  const badgeDot = (v: SavedRecord['verdict']) =>
    v === 'red' ? '🔴' : v === 'yellow' ? '🟡' : '🟢';

  const maxGuardedAmount = Math.max(
    0,
    ...records
      .filter((r) => r.verdict !== 'green')
      .map((r) => r.rechargeAmount),
  );

  const hasDiscountDiff =
    records.length >= 2 &&
    new Set(records.map((r) => r.effectiveDiscount)).size > 1;
  const hasMonthsDiff =
    records.length >= 2 &&
    new Set(records.map((r) => r.breakEvenMonths)).size > 1;
  const hasRedDiff =
    records.length >= 2 &&
    new Set(records.map((r) => r.redClauseCount)).size > 1;

  const minDiscount = Math.min(...records.map((r) => r.effectiveDiscount));
  const minMonths = Math.min(...records.map((r) => r.breakEvenMonths));
  const minRedCount = Math.min(...records.map((r) => r.redClauseCount));

  return (
    <section aria-label="阿宝消费备忘 · 本地对比账本" className="px-4 pb-3">
      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-zinc-50 transition gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
            <span className="text-[12.5px] font-bold text-[#18181B] truncate">
              {maxGuardedAmount > 0
                ? `阿宝消费备忘（最高单笔 ¥${maxGuardedAmount}）· 对比`
                : '阿宝消费备忘 · 本地对比账本'}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-[11px] font-mono font-bold tabular-nums text-zinc-700 shrink-0">
              {records.length}/3
            </span>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
          )}
        </button>

        {expanded && (
          <div className="border-t border-zinc-200 p-3 space-y-2.5 bg-[#FAF8F4]/50">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11.5px] tabular-nums">
                <thead>
                  <tr className="text-zinc-500 border-b border-zinc-200">
                    <th className="py-1.5 pr-2 font-bold">方案</th>
                    <th className="py-1.5 px-1.5 font-bold">真折扣</th>
                    <th className="py-1.5 px-1.5 font-bold">回本</th>
                    <th className="py-1.5 pl-1 font-bold text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70">
                  {records.map((rec) => {
                    const isBestDiscount =
                      hasDiscountDiff && rec.effectiveDiscount === minDiscount;
                    const isFastest =
                      hasMonthsDiff && rec.breakEvenMonths === minMonths;
                    const isSafest =
                      hasRedDiff && rec.redClauseCount === minRedCount;
                    return (
                      <tr key={rec.id}>
                        <td className="py-2 pr-2">
                          <button
                            type="button"
                            onClick={() => onLoadRecord(rec.report)}
                            className="text-left font-bold text-[#18181B] hover:underline"
                          >
                            {badgeDot(rec.verdict)} {rec.title}
                          </button>
                          <div className="text-[10.5px] text-zinc-500 flex items-center gap-1 flex-wrap mt-0.5">
                            <span>
                              充 ¥{rec.rechargeAmount} · 红灯 {rec.redClauseCount}{' '}
                              项
                            </span>
                            {isSafest && (
                              <span className="px-1 py-0.2 bg-emerald-100 text-[#059669] rounded text-[9.5px] font-bold">
                                红灯最少
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-1.5 font-bold text-[#18181B] whitespace-nowrap">
                          <span>{rec.effectiveDiscount} 折</span>
                          {isBestDiscount && (
                            <span className="block text-[9.5px] text-[#059669] font-bold">
                              最省
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-1.5 text-zinc-700 whitespace-nowrap">
                          <span>
                            {rec.breakEvenVisits}次/{rec.breakEvenMonths}月
                          </span>
                          {isFastest && (
                            <span className="block text-[9.5px] text-[#059669] font-bold">
                              最快回本
                            </span>
                          )}
                        </td>
                        <td className="py-1 pl-1 text-right">
                          <button
                            type="button"
                            onClick={() => onRemoveRecord(rec.id)}
                            aria-label={`删除 ${rec.title}`}
                            className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-zinc-400 hover:text-[#DC2626] hover:bg-red-50 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-zinc-500">
              仅保存在本地浏览器，最多支持 3 张方案同屏横评对比，点击方案名可随时调出体检单。
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
