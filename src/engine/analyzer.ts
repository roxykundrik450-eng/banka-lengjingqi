import type {
  AgentTraceStep,
  AnalysisReport,
  CardInput,
  VerdictLevel,
} from '../types';
import { calculateCardMath } from './math';
import { analyzeClauses } from './clauses';
import { generatePushbackCounters, generateRefusalScripts } from './refusal';

function decideVerdict(
  input: CardInput,
  math: ReturnType<typeof calculateCardMath>,
  findings: ReturnType<typeof analyzeClauses>['findings'],
): { verdict: VerdictLevel; badge: string; summary: string } {
  const redCount = findings.filter((f) => f.severity === 'red').length;

  if (input.cardType === 'time_pass') {
    const halfCost = math.timePassScenarios?.half.unitCost ?? input.singlePrice;
    const quarterCost =
      math.timePassScenarios?.quarter.unitCost ?? input.singlePrice;
    if (
      redCount >= 2 ||
      (math.validityMonths ?? 12) >= 18 ||
      quarterCost >= input.singlePrice
    ) {
      return {
        verdict: 'red',
        badge: '建议冷静别办',
        summary: `预付 ¥${input.rechargeAmount} 锁定 ${math.validityMonths ?? 12} 个月，需到店 ${math.breakEvenVisits} 次（约 ${math.breakEvenMonths} 个月）才回本；若出勤降至假设 50%/25%，单次成本将升至 ¥${Math.round(halfCost)}~¥${Math.round(quarterCost)}，叠加 ${redCount} 项高风险限制条款，建议先按月或单次体验。`,
      };
    }
    return {
      verdict: 'yellow',
      badge: '问清再决定',
      summary: `需连续到店 ${math.breakEvenVisits} 次（约 ${math.breakEvenMonths} 个月）才回本，且检出 ${redCount} 项重点约束条款，建议先试练 1 个月确认稳定出勤再办理。`,
    };
  }

  if (math.insufficientForOneVisit) {
    return {
      verdict: 'red',
      badge: '建议冷静别办',
      summary: `卡面总额 ¥${math.totalFaceValue} 尚不足单次扣费 ¥${math.deductPerVisit}，每次消费仍需额外现付差价，不建议办理。`,
    };
  }

  const isLongPayback = math.breakEvenMonths >= 8;
  const isVeryLongPayback = math.breakEvenMonths >= 12;
  const isBadDiscount = math.effectiveDiscount >= 8.5;
  const hasSignificantRemainder =
    math.remainderAmount >= math.deductPerVisit * 0.25 ||
    findings.some((f) => f.id === 'topup-to-activate');

  if (
    redCount >= 2 ||
    math.exceedsValidity ||
    isVeryLongPayback ||
    (isLongPayback && isBadDiscount)
  ) {
    const reasons: string[] = [];
    if (
      math.claimedDiscount &&
      math.effectiveDiscount - math.claimedDiscount > 0.4
    ) {
      reasons.push(
        `口头口径 ${math.claimedDiscount} 折，实算等效 ${math.effectiveDiscount} 折`,
      );
    } else {
      reasons.push(`真实等效 ${math.effectiveDiscount} 折`);
    }
    reasons.push(
      `按你频次需约 ${math.breakEvenMonths} 个月（${math.breakEvenVisits} 次）才回本`,
    );
    if (math.remainderAmount > 0) {
      reasons.push(
        `第 ${math.fullVisits} 次后必剩 ¥${math.remainderAmount} 尾数（清卡需另补 ¥${math.topUpNeeded}）`,
      );
    }
    if (math.exceedsValidity && math.validityMonths) {
      reasons.push(`完整花完极可能超出 ${math.validityMonths} 个月有效期`);
    } else if (redCount >= 2) {
      reasons.push(`并含 ${redCount} 项高风险约束条款`);
    }
    return {
      verdict: 'red',
      badge: '建议冷静别办',
      summary: `${reasons.join('，')}，先单次结算通常更稳妥。`,
    };
  }

  if (
    redCount === 1 ||
    isLongPayback ||
    math.effectiveDiscount >= 7.5 ||
    hasSignificantRemainder
  ) {
    return {
      verdict: 'yellow',
      badge: '问清再决定',
      summary: `真实等效 ${math.effectiveDiscount} 折，约 ${math.breakEvenMonths} 个月回本；建议先核对下方 3 个关键问题并用支付宝聊天/凭证留证后再决定。`,
    };
  }

  return {
    verdict: 'green',
    badge: '刚需高频可考虑',
    summary: `真实等效 ${math.effectiveDiscount} 折且约 ${math.breakEvenMonths} 个月即可快速回本，未检出高危限制条款，若确认长期常去可酌情办理。`,
  };
}

export function runLocalAnalysis(
  input: CardInput,
  engineSource: 'local' | 'ai-hybrid' = 'local',
  aiNote?: string,
  aiInsight?: string,
): AnalysisReport {
  const t0 = performance.now();
  const math = calculateCardMath(input);
  const t1 = performance.now();

  const { findings, questions, exemptedCount, allMatchedRuleIds } =
    analyzeClauses(input, math);
  const t2 = performance.now();

  const decision = decideVerdict(input, math, findings);
  const refusals = generateRefusalScripts(input, math);
  const pushbacks = generatePushbackCounters(input, math, allMatchedRuleIds);
  const t3 = performance.now();

  const trace: AgentTraceStep[] = [
    {
      stage: 'Perception',
      label: '方案与条款结构化提取',
      detail: `识别场景「${input.scene}」· 本金 ¥${input.rechargeAmount} / 原价 ¥${input.singlePrice}`,
      ms: 1,
    },
    {
      stage: 'Tool: MathEngine',
      label: '确定性真账与余数反演',
      detail: `实算 ${math.effectiveDiscount} 折 · ${math.breakEvenVisits} 次回本 · 余数 ¥${math.remainderAmount}`,
      ms: Math.max(0.2, Math.round((t1 - t0) * 10) / 10),
    },
    {
      stage: 'Tool: ClauseAuditor',
      label: '19 项格式条款否定感知审计',
      detail: `检出 ${findings.length} 项提示，豁免 ${exemptedCount} 项保障条款`,
      ms: Math.max(0.2, Math.round((t2 - t1) * 10) / 10),
    },
    {
      stage: 'Policy: CounterAgent',
      label: '决策定级与收银台反击策略',
      detail: `生成「${decision.badge}」及 3 轮店员追击应对策略`,
      ms: Math.max(0.2, Math.round((t3 - t2) * 10) / 10),
    },
  ];

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    input,
    verdict: decision.verdict,
    verdictBadge: decision.badge,
    verdictSummary: decision.summary,
    math,
    clauses: findings,
    exemptedClauseCount: exemptedCount,
    questions,
    refusals,
    pushbacks,
    trace,
    engineSource,
    aiNote,
    aiInsight,
  };
}
