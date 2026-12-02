import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  Link2,
  Maximize2,
  MessageSquareWarning,
  ScanLine,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  calculateEarlyExit,
  calculateGoalSeek,
  formatFrequencyLabel,
} from '../engine/math';
import type {
  AnalysisReport,
  AttendanceScenario,
  QuestionResponseStatus,
  RefusalScripts,
} from '../types';
import {
  buildDeepLinkUrl,
  downloadValidityIcs,
  exportReceiptPng,
  formatShareSummaryText,
} from '../utils/exportReceipt';

interface ReportReceiptProps {
  report: AnalysisReport;
  isSaved: boolean;
  onCopyText: (text: string, toastLabel?: string) => void;
  onSaveToLedger: (report: AnalysisReport) => void;
  onNotify: (msg: string) => void;
}

type RefusalStyle = keyof RefusalScripts;

const REFUSAL_TABS: { key: RefusalStyle; label: string }[] = [
  { key: 'polite', label: '礼貌微笑版' },
  { key: 'excuse', label: '借口脱身版' },
  { key: 'humor', label: '幽默化解版' },
];

const QUESTION_RESPONSE_OPTIONS: {
  key: Exclude<QuestionResponseStatus, 'unasked'>;
  label: string;
}[] = [
  { key: 'written', label: '同意留证' },
  { key: 'vague', label: '含糊敷衍' },
  { key: 'refused', label: '明确拒绝' },
];

export function ReportReceipt({
  report,
  isSaved,
  onCopyText,
  onSaveToLedger,
  onNotify,
}: ReportReceiptProps) {
  const [exitVisits, setExitVisits] = useState<number>(
    report.math.initialExitVisits,
  );
  const [questionResponses, setQuestionResponses] = useState<
    QuestionResponseStatus[]
  >(['unasked', 'unasked', 'unasked']);
  const [refusalTab, setRefusalTab] = useState<RefusalStyle>('polite');
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [showStepsDetail, setShowStepsDetail] = useState(false);
  const [showGoalSeek, setShowGoalSeek] = useState(false);
  const [showPushbacks, setShowPushbacks] = useState(false);
  const [showTrace, setShowTrace] = useState(false);
  const [bigTeleprompter, setBigTeleprompter] = useState(false);
  const [activePushbackId, setActivePushbackId] = useState<string | null>(null);
  const [attendanceScenario, setAttendanceScenario] =
    useState<AttendanceScenario>('quarter');
  const [goalMonths, setGoalMonths] = useState<number>(3);
  const [isExporting, setIsExporting] = useState(false);

  const mathAnchorRef = useRef<HTMLElement | null>(null);
  const clauseAnchorRef = useRef<HTMLElement | null>(null);
  const questionAnchorRef = useRef<HTMLElement | null>(null);
  const refusalAnchorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setExitVisits(report.math.initialExitVisits);
    setQuestionResponses(['unasked', 'unasked', 'unasked']);
    setCopiedRecently(false);
    setActivePushbackId(null);
    setShowStepsDetail(false);
    setShowGoalSeek(false);
    setShowPushbacks(false);
    setShowTrace(false);
    setBigTeleprompter(false);
    setAttendanceScenario('quarter');
    setGoalMonths(3);
  }, [report.id, report.math.initialExitVisits]);

  const earlyExit = useMemo(
    () => calculateEarlyExit(report.input, report.math, exitVisits),
    [report.input, report.math, exitVisits],
  );

  const goalSeek = useMemo(
    () => calculateGoalSeek(report.input, goalMonths),
    [report.input, goalMonths],
  );

  const prevLossRef = useRef<boolean>(earlyExit.isLoss);
  useEffect(() => {
    if (prevLossRef.current !== earlyExit.isLoss) {
      prevLossRef.current = earlyExit.isLoss;
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(12);
        } catch {
          // ignore
        }
      }
    }
  }, [earlyExit.isLoss]);

  const verdictStyle = {
    red: {
      dot: '🔴',
      stampText: 'text-[#DC2626] border-[#DC2626] bg-red-50/75',
      banner: 'bg-red-50/60 border-red-200',
    },
    yellow: {
      dot: '🟡',
      stampText: 'text-[#D97706] border-[#D97706] bg-amber-50/75',
      banner: 'bg-amber-50/60 border-amber-200',
    },
    green: {
      dot: '🟢',
      stampText: 'text-[#059669] border-[#059669] bg-emerald-50/75',
      banner: 'bg-emerald-50/60 border-emerald-200',
    },
  }[report.verdict];

  const setQuestionStatus = (
    idx: number,
    status: Exclude<QuestionResponseStatus, 'unasked'>,
  ) => {
    setQuestionResponses((prev) =>
      prev.map((cur, i) =>
        i === idx ? (cur === status ? 'unasked' : status) : cur,
      ),
    );
  };

  const answeredCount = questionResponses.filter((s) => s !== 'unasked').length;
  const refusedCount = questionResponses.filter((s) => s === 'refused').length;
  const vagueCount = questionResponses.filter((s) => s === 'vague').length;
  const writtenCount = questionResponses.filter((s) => s === 'written').length;

  const liveFieldVerdict = useMemo(() => {
    if (answeredCount === 0) return null;
    if (refusedCount >= 1 || vagueCount >= 2) {
      return {
        tone: 'red' as const,
        text: `现场核实动态复判：店员对关键条款${
          refusedCount >= 1 ? '明确拒绝书面确认' : '多次含糊回避'
        }，建议立即中止办卡、改为单次结算！`,
      };
    }
    if (writtenCount === 3) {
      return {
        tone: 'green' as const,
        text: '现场核实动态复判：3 项核心问题均获店员同意留证，请务必先在支付宝聊天/凭证留存文字再付款。',
      };
    }
    return {
      tone: 'amber' as const,
      text: `现场核实进展（已核 ${answeredCount}/3）：请继续确认剩余关键问题并要求文字留证。`,
    };
  }, [answeredCount, refusedCount, vagueCount, writtenCount]);

  const activeScript = report.refusals[refusalTab];

  const handleCopyScript = () => {
    onCopyText(activeScript, '已复制婉拒话术，收银台直接照着念！');
    setCopiedRecently(true);
    window.setTimeout(() => setCopiedRecently(false), 1800);
  };

  const handleExportPng = async () => {
    setIsExporting(true);
    try {
      const res = await exportReceiptPng(report);
      onNotify(
        res === 'shared'
          ? '已唤起系统分享长图'
          : '已生成并下载高清撕纸体检单 PNG！',
      );
    } catch {
      onCopyText(formatShareSummaryText(report), '已复制体检单文字摘要');
    } finally {
      setIsExporting(false);
    }
  };

  const receiptTime = useMemo(() => {
    const d = new Date(report.createdAt);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }, [report.createdAt]);

  // 进度条恒定相加为 100%
  const maxSpendBar = Math.max(0.01, report.math.totalFaceValue);
  const rawUsedPct = Math.round(
    ((report.math.fullVisits * report.math.deductPerVisit) / maxSpendBar) * 100,
  );
  const redPercent =
    report.math.remainderAmount > 0
      ? Math.max(3, Math.min(97, 100 - rawUsedPct))
      : 0;
  const blackPercent = 100 - redPercent;

  const rawBreakEvenPct =
    ((Math.min(report.math.breakEvenVisits, report.math.maxSliderVisits) - 1) /
      Math.max(1, report.math.maxSliderVisits - 1)) *
    100;
  const breakEvenMarkerPct = Math.min(92, Math.max(8, rawBreakEvenPct));

  const quickExitPills = useMemo(() => {
    const maxV = report.math.maxSliderVisits;
    const early = Math.min(maxV, Math.max(1, report.math.initialExitVisits));
    const breakeven = report.math.breakEvenVisits;
    const raw: { label: string; visits: number }[] = [
      { label: `去${early}次弃卡`, visits: early },
    ];
    if (breakeven <= maxV) {
      const statsAtBreakEven = calculateEarlyExit(
        report.input,
        report.math,
        breakeven,
      );
      if (statsAtBreakEven.netLoss <= 0) {
        raw.push({ label: `刚回本(${breakeven}次)`, visits: breakeven });
      }
    }
    raw.push({
      label:
        report.input.cardType === 'stored_value' &&
        report.math.remainderAmount > 0
          ? `补差清卡(${maxV}次)`
          : report.input.cardType === 'time_pass'
            ? `去${maxV}次`
            : `用满(${maxV}次)`,
      visits: maxV,
    });

    const seen = new Set<number>();
    return raw.filter((item) => {
      if (seen.has(item.visits)) return false;
      seen.add(item.visits);
      return true;
    });
  }, [report]);

  const activeTimePassScenario =
    report.math.timePassScenarios?.[attendanceScenario];

  const activePushback = report.pushbacks.find(
    (p) => p.id === activePushbackId,
  );

  return (
    <article
      aria-label="收银台清醒体检单"
      className="px-4 pt-1 pb-4 animate-receipt-in"
    >
      <div className="receipt-torn-top" aria-hidden="true" />

      <div className="bg-white border-x border-zinc-200/90 px-4 py-3 space-y-4 shadow-[0_6px_24px_rgba(24,24,27,0.06)]">
        {/* 吸顶小票导航 */}
        <div className="sticky top-0 z-20 -mx-4 px-4 py-2 bg-white/95 backdrop-blur-xs border-b border-dashed border-zinc-200 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-mono text-zinc-400">
            <span>RECEIPT · 收银台清醒体检单</span>
            <span className="tabular-nums">
              {receiptTime} ·{' '}
              {report.engineSource === 'ai-hybrid'
                ? 'AI+精算双核'
                : '本地双核精算'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                type="button"
                onClick={() =>
                  mathAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
                }
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-[#FAF8F4] border border-zinc-200 text-[11px] font-bold text-zinc-700 whitespace-nowrap"
              >
                真账
              </button>
              <button
                type="button"
                onClick={() =>
                  clauseAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
                }
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-[#FAF8F4] border border-zinc-200 text-[11px] font-bold text-zinc-700 whitespace-nowrap"
              >
                照妖({report.clauses.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  questionAnchorRef.current?.scrollIntoView({
                    behavior: 'smooth',
                  })
                }
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-[#FAF8F4] border border-zinc-200 text-[11px] font-bold text-zinc-700 whitespace-nowrap"
              >
                必问3题
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                refusalAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
              }
              className="shrink-0 min-h-[32px] px-2.5 py-1 rounded-md bg-[#18181B] text-white text-[11px] font-bold whitespace-nowrap"
            >
              直达嘴替 ↓
            </button>
          </div>
        </div>

        {/* 模块 1：红绿灯决策头 */}
        <section aria-label="红绿灯决策结论" className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold text-zinc-500 uppercase tracking-wider">
                方案评估对象
              </div>
              <h2 className="text-[16px] font-black text-[#18181B] leading-snug mt-0.5 break-words">
                {report.input.title}
              </h2>
              <div className="text-[11.5px] text-zinc-500 mt-0.5 tabular-nums">
                实付 ¥{report.input.rechargeAmount}
                {report.input.bonusAmount > 0
                  ? ` + 赠 ¥${report.input.bonusAmount}`
                  : ''}
                {' · '}单次原价 ¥{report.input.singlePrice}
                {' · '}
                {formatFrequencyLabel(report.input.monthsPerVisit)}
              </div>
            </div>

            <div
              className={`shrink-0 px-2.5 py-1.5 rounded-lg border-2 font-black text-[13px] tracking-wide shadow-2xs animate-stamp select-none ${verdictStyle.stampText}`}
            >
              <div className="flex items-center gap-1 whitespace-nowrap">
                <span>{verdictStyle.dot}</span>
                <span>{report.verdictBadge}</span>
              </div>
            </div>
          </div>

          {report.input.cardType === 'stored_value' &&
          report.math.claimedDiscount &&
          report.math.effectiveDiscount > report.math.claimedDiscount + 0.2 ? (
            <div className="rounded-xl bg-red-50/40 border border-dashed border-[#DC2626] px-3 py-2 flex items-center justify-between gap-2 text-[12px] tabular-nums">
              <span className="text-zinc-600">
                口头喊{' '}
                <strong className="line-through text-zinc-400">
                  {report.math.claimedDiscount} 折
                </strong>
              </span>
              <span className="text-zinc-400">➔</span>
              <span className="font-black text-[#DC2626]">
                实算 {report.math.effectiveDiscount} 折（差 +
                {(
                  report.math.effectiveDiscount - report.math.claimedDiscount
                ).toFixed(2)}{' '}
                折）
              </span>
            </div>
          ) : report.input.cardType === 'time_pass' &&
            report.math.timePassScenarios ? (
            <div className="rounded-xl bg-red-50/40 border border-dashed border-[#DC2626] px-3 py-2 flex items-center justify-between gap-2 text-[12px] tabular-nums">
              <span className="text-zinc-600">
                全勤 ¥{Math.round(report.math.timePassScenarios.ideal.unitCost)}
                /次
              </span>
              <span className="text-zinc-400">➔</span>
              <span className="font-black text-[#DC2626]">
                出勤 25% ➔ ¥
                {Math.round(report.math.timePassScenarios.quarter.unitCost)}/次
              </span>
            </div>
          ) : null}

          <div
            className={`rounded-xl border px-3 py-2.5 text-[13px] leading-relaxed font-medium text-[#18181B] ${verdictStyle.banner}`}
          >
            {report.verdictSummary}
          </div>

          {report.aiInsight && (
            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-2.5 py-2 text-[12px] text-emerald-950">
              <span className="font-bold">AI 语义补充：</span>
              {report.aiInsight}
            </div>
          )}

          {report.aiNote && (
            <div className="text-[11px] text-zinc-500 flex items-center gap-1">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#059669]" />
              <span>{report.aiNote}</span>
            </div>
          )}
        </section>

        <div className="border-t border-dashed border-zinc-200" />

        {/* 模块 2：数学真账四宫格 */}
        <section
          ref={mathAnchorRef}
          aria-label="数学真账四宫格"
          className="space-y-2.5 scroll-mt-[76px]"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-black text-[#18181B] tracking-wide">
              01 · 数学真账四宫格
            </h3>
            <span className="text-[10.5px] font-mono text-zinc-400">
              DETERMINISTIC MATH
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* 宫格 1：真实等效折扣 */}
            <div className="rounded-xl bg-[#FAF8F4] border border-zinc-200/80 p-3">
              <div className="text-[11px] font-bold text-zinc-500">
                真实等效折扣
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span
                  className={`text-[24px] leading-none font-black tabular-nums ${
                    report.math.effectiveDiscount > 10
                      ? 'text-[#DC2626]'
                      : 'text-[#18181B]'
                  }`}
                >
                  {report.math.effectiveDiscount}
                </span>
                <span className="text-[12px] font-bold text-zinc-600">
                  折{report.math.effectiveDiscount > 10 ? '（倒挂）' : ''}
                </span>
              </div>
              <div className="mt-1.5 text-[11px] leading-snug text-zinc-600 tabular-nums">
                {report.math.claimedDiscount ? (
                  <>
                    宣称{' '}
                    <span className="line-through text-zinc-400">
                      {report.math.claimedDiscount} 折
                    </span>
                    {report.math.effectiveDiscount >
                    report.math.claimedDiscount + 0.3 ? (
                      <span className="text-[#DC2626] font-semibold">
                        {' '}
                        · 口径偏高
                      </span>
                    ) : null}
                  </>
                ) : report.input.cardType === 'time_pass' ? (
                  `按${formatFrequencyLabel(report.input.monthsPerVisit)}全勤 ${report.math.timePassIdealVisits} 次`
                ) : (
                  `每次扣 ¥${report.math.deductPerVisit} 折算`
                )}
              </div>
            </div>

            {/* 宫格 2：回本次数与周期 */}
            <div className="rounded-xl bg-[#FAF8F4] border border-zinc-200/80 p-3">
              <div className="text-[11px] font-bold text-zinc-500">
                真正回本门槛
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[24px] leading-none font-black text-[#18181B] tabular-nums">
                  {report.math.breakEvenVisits}
                </span>
                <span className="text-[12px] font-bold text-zinc-600">次</span>
              </div>
              <div className="mt-1.5 text-[11px] leading-snug text-zinc-600 tabular-nums">
                约{' '}
                <strong className="text-[#18181B]">
                  {report.math.breakEvenMonths} 个月
                </strong>{' '}
                才赚回本金
                {report.math.exceedsValidity && report.math.validityMonths && (
                  <span className="block text-[#DC2626] font-bold mt-0.5">
                    超出 {report.math.validityMonths} 个月有效期!
                  </span>
                )}
              </div>
            </div>

            {/* 宫格 3：死钱视觉尾数槽 / 时段卡透明情景推演 */}
            <div className="col-span-2 rounded-xl bg-[#FAF8F4] border border-zinc-200/80 p-3">
              {report.input.cardType === 'time_pass' &&
              report.math.timePassScenarios ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-bold text-zinc-700 flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5 text-[#D97706]" />
                      出勤率衰减情景推演（按{formatFrequencyLabel(report.input.monthsPerVisit)}上限）
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { key: 'ideal', label: '理想全勤 100%' },
                        { key: 'half', label: '假设半程 50%' },
                        { key: 'quarter', label: '仅坚持 25%' },
                      ] as const
                    ).map((item) => {
                      const active = attendanceScenario === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setAttendanceScenario(item.key)}
                          className={`min-h-[36px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold border transition ${
                            active
                              ? 'bg-[#18181B] text-white border-[#18181B]'
                              : 'bg-white text-zinc-600 border-zinc-200'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {activeTimePassScenario && (
                    <div className="rounded-lg bg-white border border-zinc-200 p-2.5 flex items-center justify-between gap-2 tabular-nums">
                      <div>
                        <div className="text-[11px] text-zinc-500">
                          {report.math.validityMonths ?? 12} 个月内累计去
                        </div>
                        <div className="text-[16px] font-black text-[#18181B]">
                          {activeTimePassScenario.visits} 次
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-zinc-500">
                          折合单次真实成本
                        </div>
                        <div
                          className={`text-[16px] font-black ${
                            activeTimePassScenario.unitCost >=
                            report.input.singlePrice
                              ? 'text-[#DC2626]'
                              : 'text-[#059669]'
                          }`}
                        >
                          ¥{activeTimePassScenario.unitCost}/次
                          {activeTimePassScenario.unitCost >=
                          report.input.singlePrice
                            ? '（高于单次原价）'
                            : ''}
                        </div>
                      </div>
                    </div>
                  )}
                  <p className="text-[10.5px] text-zinc-500">
                    注：以上为不同出勤比例的数学假设推演（非统计实测），达标回本需 ≥{' '}
                    <strong className="text-[#18181B] tabular-nums">
                      {report.math.breakEvenVisits} 次
                    </strong>
                    。
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-bold text-zinc-600">
                      余额尾数消费槽（面额 ¥{report.math.totalFaceValue}）
                    </span>
                    {report.math.insufficientForOneVisit ? (
                      <span className="text-[11px] font-black text-[#DC2626] tabular-nums">
                        不足单次扣费
                      </span>
                    ) : report.math.remainderAmount > 0 ? (
                      <span className="text-[12px] font-black text-[#DC2626] tabular-nums">
                        死钱 ¥{report.math.remainderAmount}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-[#059669]">
                        可整除花完
                      </span>
                    )}
                  </div>

                  {report.math.fullVisits > 0 &&
                  report.math.fullVisits <= 10 ? (
                    <div className="flex items-center gap-1">
                      {Array.from({ length: report.math.fullVisits }).map(
                        (_, i) => (
                          <div
                            key={i}
                            title={`第 ${i + 1} 次 -¥${report.math.deductPerVisit}`}
                            className="h-6 flex-1 rounded bg-zinc-800 flex items-center justify-center text-[9.5px] font-mono text-zinc-200"
                          >
                            {i + 1}
                          </div>
                        ),
                      )}
                      {report.math.remainderAmount > 0 && (
                        <div
                          title={`卡死尾数 ¥${report.math.remainderAmount}`}
                          className="h-6 px-2 shrink-0 rounded bg-[#DC2626] text-white text-[10px] font-black flex items-center justify-center tabular-nums"
                        >
                          剩¥{report.math.remainderAmount}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-6 bg-zinc-200 rounded overflow-hidden flex text-[10px] font-bold tabular-nums">
                      <div
                        className="h-full bg-zinc-800 text-zinc-100 flex items-center justify-center px-1.5 truncate"
                        style={{ width: `${blackPercent}%` }}
                      >
                        整除 {report.math.fullVisits} 次
                      </div>
                      {redPercent > 0 && (
                        <div
                          className="h-full bg-[#DC2626] text-white flex items-center justify-center px-1 shrink-0 min-w-[46px]"
                          style={{ width: `${redPercent}%` }}
                        >
                          剩¥{report.math.remainderAmount}
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-[12px] leading-snug text-zinc-700 tabular-nums">
                    {report.math.insufficientForOneVisit ? (
                      <>
                        账面总额 ¥{report.math.totalFaceValue} 低于单次扣费 ¥
                        {report.math.deductPerVisit}，无法完整消费 1 次，还需另补{' '}
                        <strong className="text-[#DC2626]">
                          ¥{report.math.topUpNeeded}
                        </strong>
                        。
                      </>
                    ) : report.math.remainderAmount > 0 ? (
                      <>
                        每次扣 ¥{report.math.deductPerVisit}，连去{' '}
                        <strong className="text-[#18181B]">
                          {report.math.fullVisits} 次
                        </strong>
                        后必剩{' '}
                        <strong className="text-[#DC2626]">
                          ¥{report.math.remainderAmount}
                        </strong>
                        ，想清空余额需另补{' '}
                        <strong className="text-[#DC2626]">
                          ¥{report.math.topUpNeeded}
                        </strong>{' '}
                        或继续续充。
                      </>
                    ) : (
                      <>
                        每次扣 ¥{report.math.deductPerVisit}，正好整除消费{' '}
                        <strong className="text-[#18181B]">
                          {report.math.fullVisits} 次
                        </strong>
                        清零，无尾数残留。
                      </>
                    )}
                  </p>

                  {report.math.simulationSteps.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowStepsDetail((v) => !v)}
                        className="text-[11px] font-semibold text-zinc-500 hover:text-[#18181B] inline-flex items-center gap-0.5"
                      >
                        {showStepsDetail ? '收起逐次扣费明细' : '展开逐次扣费明细'}
                        {showStepsDetail ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {showStepsDetail && (
                        <div className="flex flex-wrap gap-1 pt-1.5">
                          {report.math.simulationSteps.map((s) => (
                            <span
                              key={s.visit}
                              className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-zinc-600"
                            >
                              第{s.visit}次→剩¥{s.remaining}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 宫格 4：中途弃卡/闭店止损互动滑块 + 折叠 Goal Seek */}
            <div className="col-span-2 rounded-xl bg-zinc-900 text-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-zinc-200">
                  中途弃卡 / 闭店止损测算
                </span>
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                  单次原价 ¥{report.input.singlePrice}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[12.5px] tabular-nums">
                  <span>
                    {report.math.insufficientForOneVisit ? (
                      '哪怕补差强行消费 1 次：'
                    ) : (
                      <>
                        万一我只去了{' '}
                        <strong className="text-[17px] text-amber-300">
                          {earlyExit.visits}
                        </strong>{' '}
                        次就不去了：
                      </>
                    )}
                  </span>
                  {earlyExit.includesTopUp && (
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold">
                      含补差 ¥{earlyExit.topUpPaid}
                    </span>
                  )}
                </div>

                {report.math.maxSliderVisits > 1 && (
                  <>
                    <div className="relative pt-3.5">
                      {report.math.breakEvenVisits <=
                        report.math.maxSliderVisits && (
                        <div
                          className="absolute top-0 -translate-x-1/2 text-[9.5px] font-mono text-emerald-300 whitespace-nowrap pointer-events-none"
                          style={{ left: `${breakEvenMarkerPct}%` }}
                        >
                          ▼ 回本({report.math.breakEvenVisits}次)
                        </div>
                      )}
                      <input
                        type="range"
                        aria-label="模拟万一我只去 N 次"
                        min={1}
                        max={report.math.maxSliderVisits}
                        value={Math.min(
                          exitVisits,
                          report.math.maxSliderVisits,
                        )}
                        onChange={(e) => setExitVisits(Number(e.target.value))}
                        className="calm-slider"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {quickExitPills.map((pill) => {
                        const active = earlyExit.visits === pill.visits;
                        return (
                          <button
                            key={pill.label}
                            type="button"
                            onClick={() => setExitVisits(pill.visits)}
                            className={`min-h-[32px] px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition tabular-nums ${
                              active
                                ? 'bg-amber-300 text-zinc-900 border-amber-300'
                                : 'bg-white/10 text-zinc-200 border-white/15 hover:bg-white/20'
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5 tabular-nums">
                <div className="rounded-lg bg-white/10 px-2.5 py-2">
                  <div className="text-[10.5px] text-zinc-300">
                    实际单次成本
                  </div>
                  <div className="text-[18px] font-black text-white mt-0.5">
                    ¥{earlyExit.actualUnitCost}
                    <span className="text-[11px] font-normal text-zinc-300">
                      /次
                    </span>
                  </div>
                </div>
                <div
                  className={`rounded-lg px-2.5 py-2 transition-colors ${
                    earlyExit.isLoss
                      ? 'bg-red-500/25 border border-red-400/40'
                      : 'bg-emerald-500/25 border border-emerald-400/40'
                  }`}
                >
                  <div className="text-[10.5px] text-zinc-200">
                    {earlyExit.isLoss ? '相比单次净亏损' : '相比单次已净省'}
                  </div>
                  <div
                    className={`text-[18px] font-black mt-0.5 ${
                      earlyExit.isLoss ? 'text-red-300' : 'text-emerald-300'
                    }`}
                  >
                    {earlyExit.isLoss ? '-' : '+'}¥
                    {Math.abs(earlyExit.netLoss)}
                  </div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGoalSeek((v) => !v)}
                  className="w-full flex items-center justify-between text-[11.5px] font-bold text-emerald-300"
                >
                  <span className="inline-flex items-center gap-1">
                    <Target className="w-3.5 h-3.5" />
                    谈判底线反推（Goal Seek）：怎么充才不亏？
                  </span>
                  {showGoalSeek ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {showGoalSeek && (
                  <div className="mt-2 rounded-lg bg-white/10 p-2.5 space-y-2 text-[11.5px] text-zinc-100">
                    <div className="flex items-center justify-between gap-2">
                      <span>若最多只愿承受多久回本：</span>
                      <div className="inline-flex rounded-md bg-black/35 p-0.5 text-[10.5px]">
                        {[3, 6].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setGoalMonths(m)}
                            className={`px-2 py-0.5 rounded font-bold transition ${
                              goalMonths === m
                                ? 'bg-white text-zinc-900'
                                : 'text-zinc-300'
                            }`}
                          >
                            {m} 个月内
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="leading-snug tabular-nums text-zinc-200">
                      {goalSeek.needsNegotiation ? (
                        <>
                          按当前频次 {goalSeek.targetMonths} 个月约去{' '}
                          <strong className="text-white">
                            {goalSeek.projectedVisits} 次
                          </strong>
                          ：安全充值上限建议控制在{' '}
                          <strong className="text-emerald-300">
                            ¥{goalSeek.safeMaxRecharge}
                          </strong>{' '}
                          以内（若坚持充 ¥{report.input.rechargeAmount}，需提频至{' '}
                          <strong className="text-amber-300">
                            {goalSeek.requiredFrequencyLabel}
                          </strong>{' '}
                          才能按期回本）。
                        </>
                      ) : (
                        <>
                          当前方案在 {goalSeek.targetMonths} 个月内（约去{' '}
                          <strong className="text-white">
                            {goalSeek.projectedVisits} 次
                          </strong>
                          ）即可收回本金，周期压力可控。
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="border-t border-dashed border-zinc-200" />

        {/* 模块 3：该卡小字照妖镜 */}
        <section
          ref={clauseAnchorRef}
          aria-label="该卡小字照妖镜"
          className="space-y-2.5 scroll-mt-[76px]"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-black text-[#18181B] tracking-wide flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
              02 · 该卡小字照妖镜
            </h3>
            <div className="flex items-center gap-1.5">
              {report.exemptedClauseCount > 0 && (
                <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-emerald-50 text-[#059669] font-bold tabular-nums">
                  已豁免 {report.exemptedClauseCount} 项保障表述
                </span>
              )}
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                检出 {report.clauses.length} 项
              </span>
            </div>
          </div>

          {report.aiNote?.includes('样图') && (
            <div className="rounded-lg bg-red-50/60 border border-red-200/80 px-2.5 py-1.5 text-[11px] font-bold text-[#DC2626] flex items-center gap-1.5">
              <ScanLine className="w-3.5 h-3.5 shrink-0" />
              <span>已从样图立牌小字框选定位以下限制条款</span>
            </div>
          )}

          <ul className="space-y-2">
            {report.clauses.map((clause) => {
              const isRed = clause.severity === 'red';
              return (
                <li
                  key={clause.id}
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    isRed
                      ? 'bg-red-50/45 border-red-200/90'
                      : 'bg-amber-50/45 border-amber-200/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-black ${
                        isRed
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#D97706] text-white'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-white"
                        aria-hidden="true"
                      />
                      {isRed ? '高风险红灯' : '注意黄灯'} · {clause.tag}
                    </span>
                  </div>
                  <div className="text-[11.5px] font-mono text-zinc-500 leading-snug">
                    原文：{clause.excerpt}
                  </div>
                  <p className="text-[12.5px] text-[#18181B] font-medium leading-relaxed">
                    白话提示：{clause.plainTranslation}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="border-t border-dashed border-zinc-200" />

        {/* 模块 4：收银台必问店员 3 题 + 现场回应动态重判闭环 */}
        <section
          ref={questionAnchorRef}
          aria-label="收银台必问店员3个防坑问题"
          className="space-y-2.5 scroll-mt-[76px]"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-black text-[#18181B] tracking-wide flex items-center gap-1.5 whitespace-nowrap">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
              03 · 必问店员 3 题
            </h3>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    `【办卡前书面确认清单】\n` +
                      report.questions
                        .map((q, i) => `${i + 1}. ${q}`)
                        .join('\n'),
                    '已复制留证清单，可发门店客服/支付宝聊天确认',
                  )
                }
                className="text-[11px] font-bold text-zinc-600 hover:text-[#18181B] underline whitespace-nowrap"
              >
                复制清单
              </button>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums whitespace-nowrap">
                {answeredCount === 0
                  ? '点选反应 0/3'
                  : `已核 ${answeredCount}/3`}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {report.questions.map((q, idx) => {
              const status = questionResponses[idx] ?? 'unasked';
              const isDone = status !== 'unasked';
              return (
                <div
                  key={`${report.id}-q-${idx}`}
                  className={`rounded-xl border p-2.5 space-y-2 transition ${
                    status === 'refused'
                      ? 'bg-red-50/50 border-red-200'
                      : status === 'written'
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-[#FAF8F4] border-zinc-200/90'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 w-4.5 h-4.5 rounded-full bg-zinc-200 text-[#18181B] text-[10px] font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <p
                      className={`text-[12.5px] leading-snug font-medium text-[#18181B] ${
                        isDone && status === 'written' ? 'text-zinc-600' : ''
                      }`}
                    >
                      {q}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUESTION_RESPONSE_OPTIONS.map((opt) => {
                      const active = status === opt.key;
                      const activeCls =
                        opt.key === 'written'
                          ? 'bg-[#059669] text-white border-[#059669]'
                          : opt.key === 'vague'
                            ? 'bg-[#D97706] text-white border-[#D97706]'
                            : 'bg-[#DC2626] text-white border-[#DC2626]';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setQuestionStatus(idx, opt.key)}
                          className={`min-h-[32px] px-1.5 rounded-lg text-[10.5px] font-bold border transition ${
                            active
                              ? activeCls
                              : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {liveFieldVerdict && (
            <div
              role="status"
              className={`rounded-xl border px-3 py-2 text-[12px] font-bold leading-snug ${
                liveFieldVerdict.tone === 'red'
                  ? 'bg-red-50 border-[#DC2626] text-[#DC2626]'
                  : liveFieldVerdict.tone === 'green'
                    ? 'bg-emerald-50 border-[#059669] text-[#059669]'
                    : 'bg-amber-50 border-[#D97706] text-[#D97706]'
              }`}
            >
              {liveFieldVerdict.text}
            </div>
          )}
        </section>

        <div className="border-t border-dashed border-zinc-200" />

        {/* 模块 5：社恐体面婉拒嘴替 + 全屏大字提词 + 追击反杀 + 分享长图 + 支付宝敞口对比 */}
        <section
          ref={refusalAnchorRef}
          aria-label="社恐体面婉拒嘴替"
          className="space-y-2.5 scroll-mt-[76px]"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-black text-[#18181B] tracking-wide">
              04 · 社恐体面婉拒嘴替
            </h3>
            <button
              type="button"
              onClick={() => setBigTeleprompter(true)}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 border bg-[#FAF8F4] text-[#18181B] border-zinc-300 hover:border-zinc-500 transition"
            >
              <Maximize2 className="w-3 h-3" />
              全屏大字提词
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-zinc-100 p-1 rounded-xl">
            {REFUSAL_TABS.map((tab) => {
              const active = refusalTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRefusalTab(tab.key)}
                  className={`min-h-[40px] rounded-lg text-[12px] font-bold transition ${
                    active
                      ? 'bg-white text-[#18181B] shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#FAF8F4] text-[#18181B] border border-zinc-200 p-3.5 text-[13.5px] leading-relaxed font-medium">
            “{activeScript}”
          </div>

          <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPushbacks((v) => !v)}
              className="w-full min-h-[42px] px-3 py-2 flex items-center justify-between text-[11.5px] font-bold text-zinc-700"
            >
              <span className="inline-flex items-center gap-1.5">
                <MessageSquareWarning className="w-3.5 h-3.5 text-[#D97706]" />
                如果店员继续追击话术怎么办？点此 1 秒反杀
              </span>
              {showPushbacks ? (
                <ChevronUp className="w-4 h-4 text-zinc-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-500" />
              )}
            </button>
            {showPushbacks && (
              <div className="p-2.5 pt-1 border-t border-zinc-200/70 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {report.pushbacks.map((pb) => {
                    const selected = activePushbackId === pb.id;
                    return (
                      <button
                        key={pb.id}
                        type="button"
                        onClick={() =>
                          setActivePushbackId(selected ? null : pb.id)
                        }
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border text-left transition ${
                          selected
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        {pb.trigger}
                      </button>
                    );
                  })}
                </div>
                {activePushback && (
                  <div className="rounded-lg bg-white border border-zinc-300 p-2.5 text-[12.5px] leading-relaxed text-[#18181B]">
                    <span className="font-bold text-[#059669]">接招反杀：</span>
                    {activePushback.reply}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyScript}
              className="min-h-[46px] rounded-xl bg-[#18181B] text-white text-[12.5px] font-bold flex items-center justify-center gap-1.5 hover:bg-zinc-800 active:scale-[0.99] transition"
            >
              {copiedRecently ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  已复制话术
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  一键复制话术
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportPng}
              className="min-h-[46px] rounded-xl bg-[#FAF8F4] border border-zinc-300 text-[#18181B] text-[12.5px] font-bold flex items-center justify-center gap-1.5 hover:border-zinc-500 active:scale-[0.99] transition"
            >
              <Download className="w-4 h-4" />
              {isExporting ? '生成长图中…' : '生成撕纸长图'}
            </button>

            <button
              type="button"
              onClick={() => onSaveToLedger(report)}
              className={`col-span-2 min-h-[46px] rounded-xl border text-[12.5px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.99] transition ${
                isSaved
                  ? 'bg-emerald-50 border-[#059669] text-[#059669]'
                  : 'bg-white border-zinc-300 text-[#18181B] hover:border-zinc-500'
              }`}
            >
              {isSaved ? (
                <>
                  <Check className="w-4 h-4" />
                  已记入阿宝对比账本
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" />
                  {report.verdict === 'green'
                    ? '存入本地对比账本（阿宝消费备忘）'
                    : '听阿宝劝·先不办了（存入对比账本）'}
                </>
              )}
            </button>
          </div>

          {/* 支付宝资金敞口量化对比 + 轻量化工具链接 */}
          <div className="rounded-xl bg-sky-50/65 border border-sky-200/80 p-2.5 space-y-2">
            <div className="flex items-start gap-1.5 text-[11.5px] leading-snug text-sky-950">
              <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1 min-w-0">
                <div>
                  <strong>支付宝资金敞口对比：</strong>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10.5px] tabular-nums">
                  <div className="rounded bg-white/80 border border-sky-200 px-2 py-1">
                    <span className="text-zinc-500 block">一次性预付办卡</span>
                    <strong className="text-[#DC2626]">
                      锁定资金 ¥{report.input.rechargeAmount}
                    </strong>
                  </div>
                  <div className="rounded bg-white/80 border border-sky-200 px-2 py-1">
                    <span className="text-zinc-500 block">
                      支付宝先享后付/单次
                    </span>
                    <strong className="text-[#059669]">本金沉淀 ¥0</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 pt-0.5 text-[10.5px] font-bold text-sky-900">
              <button
                type="button"
                onClick={() => {
                  downloadValidityIcs(report);
                  onNotify('已导出 .ics 防过期日历提醒');
                }}
                className="min-h-[32px] inline-flex items-center justify-center gap-1 hover:underline rounded-lg bg-white/70 border border-sky-200/70 px-1.5"
              >
                <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                <span>防过期日历</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    formatShareSummaryText(report),
                    '已复制阿宝卡片文字摘要，可转发家人把关',
                  )
                }
                className="min-h-[32px] inline-flex items-center justify-center gap-1 hover:underline rounded-lg bg-white/70 border border-sky-200/70 px-1.5"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>复制摘要</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    buildDeepLinkUrl(report.input),
                    '已复制本方案直达链接（支持阿宝卡片唤起）',
                  )
                }
                className="min-h-[32px] inline-flex items-center justify-center gap-1 hover:underline rounded-lg bg-white/70 border border-sky-200/70 px-1.5"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>直达链接</span>
              </button>
            </div>
          </div>
        </section>

        {/* 下沉至底部的审计轨迹 + 内嵌精简合规底注 */}
        <div className="border-t border-dashed border-zinc-200 pt-2 space-y-2">
          <button
            type="button"
            onClick={() => setShowTrace((v) => !v)}
            className="text-[11px] font-mono text-zinc-500 hover:text-[#18181B] inline-flex items-center gap-1"
          >
            <Cpu className="w-3 h-3 text-[#059669]" />
            {showTrace ? '收起智能体精算审计轨迹 ▴' : '查看智能体精算审计轨迹 ▾'}
          </button>

          {showTrace && (
            <div className="rounded-xl bg-zinc-950 text-zinc-200 p-2.5 space-y-1.5 text-[10.5px] font-mono">
              <div className="text-[10px] text-emerald-400 uppercase tracking-wider">
                Neuro-Symbolic Agent Execution Trace
              </div>
              {report.trace.map((step) => (
                <div
                  key={step.stage}
                  className="flex items-start justify-between gap-2 border-t border-zinc-800 pt-1"
                >
                  <div className="min-w-0">
                    <span className="text-amber-300 font-bold">
                      [{step.stage}]
                    </span>{' '}
                    <span className="text-zinc-300">{step.detail}</span>
                  </div>
                  <span className="shrink-0 text-zinc-500 tabular-nums">
                    {step.ms}ms
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="text-[10.5px] font-mono text-center text-zinc-400 tracking-wider">
            --- 凭此小票冷静 5 秒 · 理性决策 ---
          </div>
        </div>
      </div>

      <div className="receipt-torn-bottom" aria-hidden="true" />

      {bigTeleprompter && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="收银台大字提词卡"
          onClick={() => setBigTeleprompter(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] rounded-2xl bg-[#18181B] text-white border border-zinc-700 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-emerald-400">
                收银台大字提词模式（照着念即可）
              </span>
              <button
                type="button"
                onClick={() => setBigTeleprompter(false)}
                aria-label="关闭提词卡"
                className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-white/10 p-1 rounded-xl">
              {REFUSAL_TABS.map((tab) => {
                const active = refusalTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setRefusalTab(tab.key)}
                    className={`min-h-[38px] rounded-lg text-[11.5px] font-bold transition ${
                      active
                        ? 'bg-white text-[#18181B]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[21px] font-bold leading-relaxed text-white py-2">
              “{activeScript}”
            </p>

            <button
              type="button"
              onClick={() => {
                handleCopyScript();
                setBigTeleprompter(false);
              }}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 text-zinc-950 font-black text-[14px] flex items-center justify-center gap-1.5"
            >
              <Copy className="w-4 h-4" />
              一键复制并关闭
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
