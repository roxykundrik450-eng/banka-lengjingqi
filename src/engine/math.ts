import type {
  CardInput,
  EarlyExitStats,
  GoalSeekResult,
  MathResult,
  RemainderSimulationStep,
} from '../types';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * 格式化频次展示文案（支持每周多次与多周一次）
 */
export function formatFrequencyLabel(monthsPerVisit: number): string {
  if (monthsPerVisit < 0.22) {
    const timesPerWeek = Math.max(1, Math.round(0.25 / monthsPerVisit));
    return `每周 ${timesPerWeek} 次`;
  }
  if (monthsPerVisit <= 0.28) return '每周 1 次';
  if (monthsPerVisit <= 0.55) return '每 2 周 1 次';
  if (monthsPerVisit <= 0.85) return '每 3 周 1 次';
  if (Math.abs(monthsPerVisit - 1) < 0.08) return '每月 1 次';
  if (Math.abs(monthsPerVisit - 3) < 0.1) return '每季度 1 次';
  return `每 ${round1(monthsPerVisit)} 个月 1 次`;
}

/**
 * 从条款或口述文本中解析宣称折扣（先匹配 "75折/88折"，再匹配 "6折/6.5折"）
 */
export function parseClaimedDiscountFromText(text: string): number | null {
  const twoDigit = text.match(/([1-9]\d)\s*折/);
  if (twoDigit) {
    const parsed = Number(twoDigit[1]) / 10;
    if (parsed > 0 && parsed < 10) return round2(parsed);
  }
  const match = text.match(/([1-9](?:\.\d{1,2})?)\s*折/);
  if (!match) return null;
  const parsed = Number(match[1]);
  if (Number.isNaN(parsed) || parsed <= 0 || parsed >= 10) return null;
  return parsed;
}

/**
 * 从条款或口述文本中解析有效期（月）
 */
export function parseValidityMonthsFromText(text: string): number | null {
  if (!text) return null;
  if (/无有效期|永久有效|长期有效|不设有效期/.test(text)) return null;
  if (/(?:有效期|卡期|限期|半年卡|半年内)/.test(text) && /半年/.test(text)) {
    return 6;
  }

  const dayMatch = text.match(
    /(?:有效期|使用期限|限期|卡期|需在)[^\d]{0,4}(\d+)\s*[天日]|(\d+)\s*[天日](?:内有效|内用完|过期|到期|作废|清零)/,
  );
  if (dayMatch) {
    const days = Number(dayMatch[1] ?? dayMatch[2]);
    if (!Number.isNaN(days) && days >= 7 && days <= 3650) {
      return Math.max(1, Math.round(days / 30));
    }
  }

  const yearMatch = text.match(
    /(?:有效期|使用期限|限期|卡期|需在|办理|开卡)[^\d]{0,6}(\d+(?:\.\d+)?)\s*年|(\d+(?:\.\d+)?)\s*年(?:卡|无限卡|内有效|内用完|过期|到期|清零|作废)/,
  );
  if (yearMatch) {
    const years = Number(yearMatch[1] ?? yearMatch[2]);
    if (!Number.isNaN(years) && years > 0 && years <= 10) {
      return Math.round(years * 12);
    }
  }

  const monthMatch = text.match(
    /(?:有效期|使用期限|限期|卡期|需在|限)[^\d]{0,4}(\d+)\s*个?月|(\d+)\s*个?月(?:内有效|内用完|过期|到期|清零|作废)/,
  );
  if (monthMatch) {
    const months = Number(monthMatch[1] ?? monthMatch[2]);
    if (!Number.isNaN(months) && months > 0 && months <= 120) {
      return months;
    }
  }

  if (
    /(?:^|[^\d])(?:年卡|两年卡|1年卡)/.test(text) &&
    !/\d+(?:\.\d+)?\s*年/.test(text)
  ) {
    return /两年/.test(text) ? 24 : 12;
  }
  if (/季卡/.test(text)) return 3;
  if (/月卡/.test(text) && !/\d+\s*个?月/.test(text)) return 1;

  return null;
}

function safePositive(val: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(0.01, num);
}

/**
 * 核心数学真账引擎（纯本地确定性计算，统一 0.01 元下限防分裂）
 */
export function calculateCardMath(rawInput: CardInput): MathResult {
  const singlePrice = safePositive(rawInput.singlePrice, 1);
  const rechargeAmount = safePositive(rawInput.rechargeAmount, 1);
  const bonusAmount = Math.max(0, Number(rawInput.bonusAmount) || 0);
  const monthsPerVisit = Math.max(0.05, Number(rawInput.monthsPerVisit) || 1);
  const deductPerVisit = safePositive(
    rawInput.memberPerVisitPrice ?? singlePrice,
    singlePrice,
  );

  const totalFaceValue = round2(rechargeAmount + bonusAmount);
  const claimedDiscount =
    rawInput.claimedDiscount ?? parseClaimedDiscountFromText(rawInput.termsText);
  const validityMonths =
    rawInput.validityMonths ?? parseValidityMonthsFromText(rawInput.termsText);

  const breakEvenVisits = Math.max(1, Math.ceil(rechargeAmount / singlePrice));
  const breakEvenMonths = round1(breakEvenVisits * monthsPerVisit);

  if (rawInput.cardType === 'time_pass') {
    const passMonths = validityMonths ?? 12;
    const idealVisits = Math.max(1, Math.floor(passMonths / monthsPerVisit));
    const idealUnitCost = round2(rechargeAmount / idealVisits);
    // 不做 10 折封顶，如实暴露低频次下的价格倒挂
    const effectiveDiscount = round2((idealUnitCost / singlePrice) * 10);

    const halfVisits = Math.max(1, Math.round(idealVisits * 0.5));
    const quarterVisits = Math.max(1, Math.round(idealVisits * 0.25));

    const timePassScenarios = {
      ideal: { visits: idealVisits, unitCost: idealUnitCost },
      half: { visits: halfVisits, unitCost: round2(rechargeAmount / halfVisits) },
      quarter: {
        visits: quarterVisits,
        unitCost: round2(rechargeAmount / quarterVisits),
      },
    };

    const maxSliderVisits = Math.max(breakEvenVisits + 8, 24);
    const initialExitVisits = Math.min(
      maxSliderVisits,
      rawInput.defaultExitVisits ?? Math.max(2, Math.floor(breakEvenVisits * 0.6)),
    );

    return {
      totalFaceValue,
      deductPerVisit: singlePrice,
      insufficientForOneVisit: false,
      effectiveDiscount,
      claimedDiscount,
      breakEvenVisits,
      breakEvenMonths,
      fullVisits: idealVisits,
      remainderAmount: 0,
      topUpNeeded: 0,
      exceedsValidity: breakEvenMonths > passMonths,
      validityMonths: passMonths,
      simulationSteps: [],
      timePassScenarios,
      timePassIdealVisits: idealVisits,
      timePassDecayedVisits: quarterVisits,
      timePassDecayedUnitCost: timePassScenarios.quarter.unitCost,
      maxSliderVisits,
      initialExitVisits,
    };
  }

  // 储值卡精确余额迭代推演
  const insufficientForOneVisit = totalFaceValue < deductPerVisit;
  const effectiveDiscount = round2(
    (deductPerVisit / singlePrice) * (rechargeAmount / totalFaceValue) * 10,
  );

  const fullVisits = Math.floor(totalFaceValue / deductPerVisit);
  const remainderAmount = round2(totalFaceValue - fullVisits * deductPerVisit);
  const topUpNeeded =
    remainderAmount > 0 ? round2(deductPerVisit - remainderAmount) : 0;

  const simulationSteps: RemainderSimulationStep[] = [];
  let cursor = totalFaceValue;
  for (let i = 1; i <= Math.min(fullVisits, 30); i++) {
    cursor = round2(cursor - deductPerVisit);
    simulationSteps.push({
      visit: i,
      deducted: deductPerVisit,
      remaining: cursor,
    });
  }

  const totalConsumeMonths = round1(Math.max(1, fullVisits) * monthsPerVisit);
  const exceedsValidity =
    validityMonths !== null && totalConsumeMonths > validityMonths;

  const maxSliderVisits = Math.max(
    1,
    fullVisits + (remainderAmount > 0 ? 1 : 0),
  );
  const initialExitVisits = Math.min(
    maxSliderVisits,
    rawInput.defaultExitVisits ?? Math.max(1, Math.min(3, breakEvenVisits - 1 || 1)),
  );

  return {
    totalFaceValue,
    deductPerVisit,
    insufficientForOneVisit,
    effectiveDiscount,
    claimedDiscount,
    breakEvenVisits,
    breakEvenMonths,
    fullVisits,
    remainderAmount,
    topUpNeeded,
    exceedsValidity,
    validityMonths,
    simulationSteps,
    maxSliderVisits,
    initialExitVisits,
  };
}

/**
 * 中途弃卡 / 闭店止损实时测算（与 calculateCardMath 共用一致单价下限）
 */
export function calculateEarlyExit(
  input: CardInput,
  math: MathResult,
  visitsInput: number,
): EarlyExitStats {
  const singlePrice = safePositive(input.singlePrice, 1);
  const baseSpent = round2(safePositive(input.rechargeAmount, 1));

  if (input.cardType === 'stored_value') {
    const maxVisits = Math.max(
      1,
      math.fullVisits + (math.remainderAmount > 0 ? 1 : 0),
    );
    const visits = Math.min(maxVisits, Math.max(1, Math.round(visitsInput)));

    const triggersTopUp =
      (math.insufficientForOneVisit || visits > math.fullVisits) &&
      math.remainderAmount > 0;
    const topUpPaid = triggersTopUp ? math.topUpNeeded : 0;
    const totalSpent = round2(baseSpent + topUpPaid);
    const worthAtOriginal = round2(visits * singlePrice);
    const actualUnitCost = round2(totalSpent / visits);
    const netLoss = round2(totalSpent - worthAtOriginal);

    return {
      visits,
      totalSpent,
      worthAtOriginal,
      actualUnitCost,
      netLoss,
      isLoss: netLoss > 0,
      includesTopUp: triggersTopUp,
      topUpPaid,
    };
  }

  const visits = Math.max(1, Math.round(visitsInput));
  const worthAtOriginal = round2(visits * singlePrice);
  const actualUnitCost = round2(baseSpent / visits);
  const netLoss = round2(baseSpent - worthAtOriginal);

  return {
    visits,
    totalSpent: baseSpent,
    worthAtOriginal,
    actualUnitCost,
    netLoss,
    isLoss: netLoss > 0,
    includesTopUp: false,
    topUpPaid: 0,
  };
}

/**
 * 安全充卡谈判底线反推（Goal Seek）
 */
export function calculateGoalSeek(
  input: CardInput,
  targetMonths: number,
): GoalSeekResult {
  const singlePrice = safePositive(input.singlePrice, 1);
  const rechargeAmount = safePositive(input.rechargeAmount, 1);
  const safeTarget = Math.max(1, targetMonths);
  const monthsPerVisit = Math.max(0.05, input.monthsPerVisit);
  const projectedVisits = Math.max(1, Math.floor(safeTarget / monthsPerVisit));
  const safeMaxRecharge = Math.max(
    round2(singlePrice),
    round2(Math.floor(projectedVisits * singlePrice * 100) / 100),
  );
  const breakEvenVisits = Math.max(1, Math.ceil(rechargeAmount / singlePrice));
  const requiredFrequencyMonths = Math.max(
    0.05,
    round2(safeTarget / breakEvenVisits),
  );

  return {
    targetMonths: safeTarget,
    projectedVisits,
    safeMaxRecharge,
    requiredFrequencyMonths,
    requiredFrequencyLabel: formatFrequencyLabel(requiredFrequencyMonths),
    needsNegotiation: rechargeAmount > safeMaxRecharge,
  };
}
