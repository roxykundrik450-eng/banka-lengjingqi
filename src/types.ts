export type SceneId = 'hair' | 'gym' | 'nail' | 'food' | 'car' | 'other';

export type CardType = 'stored_value' | 'time_pass';

export type VerdictLevel = 'red' | 'yellow' | 'green';

export type AttendanceScenario = 'ideal' | 'half' | 'quarter';

export interface CardInput {
  id?: string;
  title: string;
  scene: SceneId;
  cardType: CardType;
  /** 单次原价（元） */
  singlePrice: number;
  /** 本次实际充值/买卡金额（元） */
  rechargeAmount: number;
  /** 赠送金额（元） */
  bonusAmount: number;
  /** 会员折后单次扣费（元），未指定时等于 singlePrice */
  memberPerVisitPrice?: number;
  /** 预计几个月去一次（例如 1.5 表示 1.5 个月一次，0.25 表示每周 1 次） */
  monthsPerVisit: number;
  /** 有效期（月），可选 */
  validityMonths?: number;
  /** 店员口头宣称折扣（如 6.0 表示 6 折），可选 */
  claimedDiscount?: number;
  /** 小字条款或店员口头承诺文本 */
  termsText: string;
  /** 默认早期止损滑块次数 */
  defaultExitVisits?: number;
  /** 健身房等时段卡标记 */
  isGymDecayPreset?: boolean;
}

export interface RemainderSimulationStep {
  visit: number;
  deducted: number;
  remaining: number;
}

export interface TimePassScenarioStats {
  visits: number;
  unitCost: number;
}

export interface MathResult {
  /** 账面总额 = 充值 + 赠送 */
  totalFaceValue: number;
  /** 每次卡内扣费 */
  deductPerVisit: number;
  /** 账面总额是否不足以完整消费 1 次 */
  insufficientForOneVisit: boolean;
  /** 真实等效折扣（例如 7.27 表示 7.27 折） */
  effectiveDiscount: number;
  /** 店员宣称折扣（若无则为 null） */
  claimedDiscount: number | null;
  /** 真正回本所需消费次数（按单次原价折算，至少用回本金） */
  breakEvenVisits: number;
  /** 按用户频次折算的回本月数 */
  breakEvenMonths: number;
  /** 完整消费次数（余数迭代前可整次消费次数） */
  fullVisits: number;
  /** 第 fullVisits 次消费后卡内剩余尴尬尾数（元） */
  remainderAmount: number;
  /** 为清空尾数需额外补现金（元），若无尾数则为 0 */
  topUpNeeded: number;
  /** 余额推演是否超出有效期导致余款过期风险 */
  exceedsValidity: boolean;
  /** 有效期（月） */
  validityMonths: number | null;
  /** 迭代模拟明细（用于可视化进度/小表） */
  simulationSteps: RemainderSimulationStep[];
  /** 时段卡（如健身房年卡/两年卡）透明 3 档假设出勤推演 */
  timePassScenarios?: {
    ideal: TimePassScenarioStats;
    half: TimePassScenarioStats;
    quarter: TimePassScenarioStats;
  };
  timePassIdealVisits?: number;
  timePassDecayedVisits?: number;
  timePassDecayedUnitCost?: number;
  /** 默认的滑块上限次数 */
  maxSliderVisits: number;
  /** 推荐默认滑块初始值 */
  initialExitVisits: number;
}

export interface EarlyExitStats {
  visits: number;
  totalSpent: number;
  worthAtOriginal: number;
  actualUnitCost: number;
  /** 正数代表净亏损，负数代表已回本且净省 */
  netLoss: number;
  isLoss: boolean;
  /** 是否触发第 fullVisits+1 次尾数补差价 */
  includesTopUp: boolean;
  topUpPaid: number;
}

export type QuestionResponseStatus = 'unasked' | 'written' | 'vague' | 'refused';

export interface GoalSeekResult {
  targetMonths: number;
  projectedVisits: number;
  safeMaxRecharge: number;
  requiredFrequencyMonths: number;
  requiredFrequencyLabel: string;
  needsNegotiation: boolean;
}

export interface ClauseFinding {
  id: string;
  severity: 'red' | 'yellow';
  tag: string;
  excerpt: string;
  plainTranslation: string;
}

export interface RefusalScripts {
  polite: string;
  excuse: string;
  humor: string;
}

export interface CounterPushback {
  id: string;
  trigger: string;
  reply: string;
}

export interface AgentTraceStep {
  stage: string;
  label: string;
  detail: string;
  ms: number;
}

export interface AnalysisReport {
  id: string;
  createdAt: number;
  input: CardInput;
  verdict: VerdictLevel;
  verdictBadge: string;
  verdictSummary: string;
  math: MathResult;
  clauses: ClauseFinding[];
  exemptedClauseCount: number;
  questions: string[];
  refusals: RefusalScripts;
  pushbacks: CounterPushback[];
  trace: AgentTraceStep[];
  engineSource: 'local' | 'ai-hybrid';
  aiNote?: string;
  aiInsight?: string;
}

export interface SavedRecord {
  id: string;
  savedAt: number;
  title: string;
  scene: SceneId;
  verdict: VerdictLevel;
  verdictBadge: string;
  effectiveDiscount: number;
  breakEvenVisits: number;
  breakEvenMonths: number;
  redClauseCount: number;
  rechargeAmount: number;
  report: AnalysisReport;
}

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface PresetScenario {
  key: string;
  emoji: string;
  shortTitle: string;
  offerLine: string;
  input: CardInput;
}
