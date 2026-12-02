import type { CardInput, ClauseFinding, MathResult, SceneId } from '../types';

interface ClauseRule {
  id: string;
  severity: 'red' | 'yellow';
  tag: string;
  pattern: RegExp;
  /** 局部否定/利好豁免窗口：命中位置前后 14 字内出现该模式则视为正常保障条款予以豁免 */
  negatePattern?: RegExp;
  plainTranslation: string;
  question: string;
  priority: number;
}

/**
 * 19 条中文预付卡消费条款审计规则（支持局部否定豁免与中立合规表述）
 */
export const CLAUSE_RULES: ClauseRule[] = [
  {
    id: 'no-refund',
    severity: 'red',
    tag: '退费限制',
    pattern:
      /不退|概不退|不予退|不支持退|不可退|不予?退换|概不退换|不支持提现|不可提现|不折现|不找零|一经办理.{0,8}(?:概不|不予|不可|不支持|无法)退/,
    negatePattern: /(?:随时|无理由|无条件|支持|自由|按比例)退(?:费|款|卡|余额)/,
    plainTranslation:
      '一旦付款后续若搬家、更换服务人员或门店变动，剩余本金退回难度较高，前期资金流动性受限。',
    question: '若日后工作调动或搬离本区，未消费余额如何核算退费？能否在支付宝聊天或备注确认？',
    priority: 100,
  },
  {
    id: 'no-transfer',
    severity: 'red',
    tag: '限制转让',
    pattern: /不转|不可转|不支持转|不能转|无法转|禁止转[让卡]|不得转[让卡]|仅限本人/,
    negatePattern: /(?:支持|允许|可免费)转(?:让|卡|赠)/,
    plainTranslation:
      '本人近期去不了时，难以转给亲友或他人代用，容易造成卡内余款闲置沉淀。',
    question: '实在用不完时，家人或朋友能否带卡代用，或办理一次免费转卡登记？',
    priority: 92,
  },
  {
    id: 'final-interpretation',
    severity: 'red',
    tag: '单方解释权',
    pattern: /最终解释权|解释权归/,
    plainTranslation:
      '属于常见的单方权利倾斜格式表述，后续规则变更争议较大；参考《消保法》第 26 条，建议要求门店书面明示细则。',
    question: '所有活动规则和收费标准能否现在发我支付宝文字版，不以口头解释为准？',
    priority: 95,
  },
  {
    id: 'expiry-forfeit',
    severity: 'red',
    tag: '有效期清零风险',
    pattern:
      /(?:有效期(?:为|仅|限)?\s*\d+|(?:过期|逾期|到期|超时).{0,6}(?:清零|作废|失效|扣除)|限\s*\d+\s*个?[月年]|年内用完)/,
    negatePattern: /无有效期|永久有效|长期有效|自动顺延|免费延期/,
    plainTranslation:
      '存在明确使用期限约束，若到期未消费完可能面临余额作废或需额外付费/续充激活的风险。',
    question: '到期后如果卡里仍有未用完的余额，是免费自动顺延还是会直接清零？',
    priority: 94,
  },
  {
    id: 'transfer-fee',
    severity: 'red',
    tag: '高额退转手续费',
    pattern: /(?:退卡|转卡|变更).{0,10}(?:手续费|违约金|\d+%|扣费)/,
    negatePattern: /免收?手续费|零手续费|不收手续费/,
    plainTranslation:
      '虽名义上允许退卡或转卡，但会额外扣除一定比例手续费，实际退回金额可能明显缩水。',
    question: '退/转卡手续费是按剩余未消费余额算，还是按总充值本金的百分比扣？',
    priority: 90,
  },
  {
    id: 'hidden-surcharge',
    severity: 'red',
    tag: '附加项目另计费',
    pattern:
      /另加|另行计费|另收费|额外收费|另算|另付|点名费|服务费|不包|不含|加固|卸甲|总监|首席|升级费/,
    negatePattern:
      /(?:免(?:费)?(?:卸甲|加固|点名)|免收?(?:服务费|点名费)|无服务费|不收点名费|不另加|无额外收费|全包|包含卸甲)/,
    plainTranslation:
      '基础卡费之外，常用项目或指定人员服务可能另行计价，会导致实际每次到店支出高于预期。',
    question: '卡内余额能否直接抵扣指定人员、加项或耗材等所有附加费？具体加价明细是多少？',
    priority: 96,
  },
  {
    id: 'no-extension-renovation',
    severity: 'red',
    tag: '停业期间不顺延',
    pattern: /装修.{0,8}不顺延|停业.{0,8}不顺延|闭馆.{0,8}不补/,
    plainTranslation:
      '若门店因装修或调整暂停营业，消费者损失的可使用时长不予顺延补偿，相当于隐性缩短卡期。',
    question: '如果门店装修或连续停业超过 7 天，卡期是否等天数顺延？能否写入电子协议？',
    priority: 89,
  },
  {
    id: 'freeze-fee',
    severity: 'yellow',
    tag: '停卡/锁卡另收费',
    pattern: /停卡费|锁卡费|冻结.{0,6}(?:费|元)|挂失.{0,6}费/,
    negatePattern: /免费停卡|免费冻结|不收停卡费/,
    plainTranslation:
      '因出差或伤病需要暂停卡期时，需额外支付停卡或冻结费用，增加了中途调整成本。',
    question: '出差或生病申请暂停卡期最长可停多久？停卡期间收不收管理费？',
    priority: 81,
  },
  {
    id: 'holiday-restriction',
    severity: 'yellow',
    tag: '周末节假日限用',
    pattern:
      /(?:节假日|周末)(?:限用|不可用|需?加价|补差)|仅限工作日/,
    negatePattern: /周末节假日通用|全时段通用|节假日可用|不加价|不限用/,
    plainTranslation:
      '将优惠可用时段限制在非高峰或工作日，上班族最常用的周末时段可能受限或需额外补差。',
    question: '周末和法定节假日使用这张卡，是完全不可用还是每次需要另外补差价？',
    priority: 86,
  },
  {
    id: 'deposit-nonrefundable',
    severity: 'red',
    tag: '定金退还限制',
    pattern: /定金.{0,6}不退|订金不退|押金不退/,
    negatePattern: /定金可退|随时退定金/,
    plainTranslation:
      '交易常识中“定金”通常适用定金罚则，一旦反悔退还难度较大；在看清全部细则前谨慎先付定金。',
    question: '这笔钱收款凭证上写“定金”还是可随时原路退回的“预付款/意向金”？',
    priority: 91,
  },
  {
    id: 'deduct-original-price',
    severity: 'red',
    tag: '退卡按门市原价核算',
    pattern: /按原价.{0,8}扣|扣除已享受优惠|原价核算/,
    plainTranslation:
      '日常消费按折后价，但中途退卡时可能按门市原价倒扣已消费次数，导致可退余额大幅减少。',
    question: '若中途申请退卡，已消费次数是按折后实付单价扣，还是按门市原价倒扣？',
    priority: 93,
  },
  {
    id: 'bonus-restriction',
    severity: 'yellow',
    tag: '赠金使用设限',
    pattern:
      /(?:赠金|赠送(?:金额|余额)?).{0,10}(?:仅限|不能|不可|不退|作废|最后使用)|(?:优先|先)扣.{0,4}本金/,
    negatePattern: /赠金与本金同权|全场无限制通用|按比例同时扣除/,
    plainTranslation:
      '赠送金额常设单独使用范围或优先消耗本金，退卡核算时赠金通常不计入可退基数。',
    question: '消费时是按比例同时扣本金和赠金，还是先扣完本金？赠金能消费店内哪些项目？',
    priority: 84,
  },
  {
    id: 'no-stack-discount',
    severity: 'yellow',
    tag: '不与线上特惠同享',
    pattern: /不与.{0,8}(?:同享|叠加)|不参与.{0,6}活动|特价项目不可用/,
    plainTranslation:
      '办卡后可能发现线上团购特惠价更低，但卡内储值余额无法直接用于门店的特价团购项目。',
    question: '以后门店在线上推出低价团购或特价单品时，能直接用卡内余额结算吗？',
    priority: 80,
  },
  {
    id: 'topup-to-activate',
    severity: 'red',
    tag: '余额耗尽/续充锁定',
    pattern: /耗尽前|续充.{0,6}激活|再充|低于.{0,6}不可用/,
    plainTranslation:
      '结合单次扣费留下的余额尾数，可能出现余款无法单次使用、必须继续续充或补差才能清卡的锁定感。',
    question: '最后一次卡内余额不足单次费用时，允许直接用支付宝扫码补差价清卡注销吗？',
    priority: 88,
  },
  {
    id: 'single-store-only',
    severity: 'yellow',
    tag: '仅限单店使用',
    pattern: /仅限本[门]?店|跨店.{0,6}(?:不可|加价)|连锁不通用/,
    negatePattern: /全国门店通用|全市通用|跨店通用/,
    plainTranslation:
      '仅支持当前单店消费，跨门店无法通用；若搬家或门店调整，后续跨区履约会很麻烦。',
    question: '这张卡在同品牌其他分店能通用吗？若当前门店调整，同城门店是否承接余额？',
    priority: 78,
  },
  {
    id: 'no-show-penalty',
    severity: 'yellow',
    tag: '爽约/改约扣费',
    pattern: /爽约|未提前.{0,6}取消.{0,6}扣|迟到.{0,6}作废/,
    plainTranslation:
      '临时有事改约若超时可能被直接扣除费用，但服务方临时改期时往往缺乏对等补偿约定。',
    question: '临时有事改约提前几小时沟通不扣次？如果门店技师调班如何安排？',
    priority: 74,
  },
  {
    id: 'min-spend',
    severity: 'yellow',
    tag: '单次最低消费门槛',
    pattern: /满\s*\d+\s*(?:可用|减)|最低消费|每次限用/,
    plainTranslation:
      '单次使用存在门槛限制，可能迫使每次到店额外搭配消费才能触发折扣。',
    question: '每次刷卡有最低消费金额或必须搭配其他项目的限制吗？',
    priority: 76,
  },
  {
    id: 'basic-only',
    severity: 'yellow',
    tag: '仅限基础款式/项目',
    pattern: /仅限基础|指定.{0,6}项目|特价款|基础款/,
    plainTranslation:
      '会员价可能仅覆盖入门基础项目，实际到店常选的热门项目需额外加价升级。',
    question: '店内热门款式和常规服务里，哪些可以直接全额刷卡不用额外加价？',
    priority: 79,
  },
  {
    id: 'today-pressure',
    severity: 'yellow',
    tag: '限时促单话术',
    pattern:
      /(?:仅限|限)?(?:今日|今天)(?:办理|特价|特惠|优惠|免费|截止|有效)|最后\s*\d+\s*个?名额|明天涨价|现场办理/,
    plainTranslation:
      '典型的现场限时催单口径，意在压缩思考时间；理性消费建议先按单次体验，确认需求再决定。',
    question: '我今天先单次体验一次，如果觉得合适下周再来办卡能按同样政策申请吗？',
    priority: 82,
  },
];

function extractExcerpt(text: string, match: RegExpMatchArray): string {
  const idx = match.index ?? 0;
  let start = Math.max(0, idx - 8);
  // 尽量对齐到前一个标点符号之后，避免截取“……值卡”半个词
  const lookback = text.slice(Math.max(0, idx - 14), idx);
  const punctOffset = Math.max(
    lookback.lastIndexOf('，'),
    lookback.lastIndexOf('、'),
    lookback.lastIndexOf('。'),
    lookback.lastIndexOf('；'),
    lookback.lastIndexOf('：'),
    lookback.lastIndexOf(','),
    lookback.lastIndexOf(';'),
  );
  if (punctOffset !== -1) {
    start = Math.max(0, idx - 14) + punctOffset + 1;
  } else if (idx <= 18) {
    start = 0;
  }

  const end = Math.min(text.length, idx + match[0].length + 12);
  const slice = text.slice(start, end).replace(/\s+/g, ' ').trim();
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${slice}${suffix}`;
}

export function analyzeClauses(
  input: CardInput,
  math: MathResult,
): {
  findings: ClauseFinding[];
  questions: string[];
  exemptedCount: number;
  allMatchedRuleIds: string[];
} {
  const text = input.termsText.trim();
  const matched: { rule: ClauseRule; finding: ClauseFinding }[] = [];
  let exemptedCount = 0;

  for (const rule of CLAUSE_RULES) {
    const globalRe = new RegExp(rule.pattern.source, 'g');
    let hitMatch: RegExpMatchArray | null = null;
    let sawExemptedMatch = false;

    for (const m of text.matchAll(globalRe)) {
      const idx = m.index ?? 0;
      const windowStart = Math.max(0, idx - 14);
      const windowEnd = Math.min(text.length, idx + m[0].length + 14);
      const localWindow = text.slice(windowStart, windowEnd);
      const hasTurnRestriction =
        /但|不过|超过|超\s*\d+|逾期|以外|之后|除外|不可|禁止|不得|不予|不支持|取消|非/.test(
          localWindow,
        );

      if (
        rule.negatePattern &&
        rule.negatePattern.test(localWindow) &&
        !hasTurnRestriction
      ) {
        sawExemptedMatch = true;
        continue;
      }

      hitMatch = m;
      break;
    }

    if (hitMatch) {
      matched.push({
        rule,
        finding: {
          id: rule.id,
          severity: rule.severity,
          tag: rule.tag,
          excerpt: `“${extractExcerpt(text, hitMatch)}”`,
          plainTranslation: rule.plainTranslation,
        },
      });
    } else if (sawExemptedMatch) {
      exemptedCount += 1;
    }
  }

  matched.sort((a, b) => {
    if (a.rule.severity !== b.rule.severity) {
      return a.rule.severity === 'red' ? -1 : 1;
    }
    return b.rule.priority - a.rule.priority;
  });

  const findings: ClauseFinding[] = matched.slice(0, 4).map((m) => m.finding);
  const questions: string[] = [];

  for (const item of matched) {
    if (questions.length < 3 && !questions.includes(item.rule.question)) {
      questions.push(item.rule.question);
    }
  }

  if (findings.length < 2 && math.exceedsValidity && math.validityMonths) {
    const estMonths =
      input.cardType === 'time_pass'
        ? math.breakEvenMonths
        : Math.round(math.fullVisits * input.monthsPerVisit * 10) / 10;
    findings.push({
      id: 'math-expiry-trap',
      severity: 'red',
      tag: '周期超出有效期',
      excerpt: `“有效期 ${math.validityMonths} 个月（预计需 ${estMonths} 个月）”`,
      plainTranslation:
        '按你目前的消费频次，未花完卡内额度就可能触及有效期上限，存在余款过期风险。',
    });
  }

  if (findings.length < 2 && math.remainderAmount > 0) {
    findings.push({
      id: 'math-remainder-trap',
      severity: 'yellow',
      tag: '余额尾数锁定',
      excerpt: `“第 ${math.fullVisits} 次后必剩 ¥${math.remainderAmount} 尾数”`,
      plainTranslation: `用完 ${math.fullVisits} 次后卡内余额不足再来 1 次，想清卡要么放弃这 ¥${math.remainderAmount}，要么需另外补足 ¥${math.topUpNeeded}。`,
    });
  }

  if (
    findings.length < 2 &&
    math.claimedDiscount !== null &&
    math.effectiveDiscount - math.claimedDiscount > 0.6
  ) {
    findings.push({
      id: 'math-discount-inflation',
      severity: 'yellow',
      tag: '宣传口径偏差',
      excerpt: `“口头口径 ${math.claimedDiscount} 折，实算等效 ${math.effectiveDiscount} 折”`,
      plainTranslation:
        '由于赠送金额计入总面值分母，实际每次现金付出占比折算后的真实折扣，与口头宣称折扣存在明显差距。',
    });
  }

  if (findings.length === 0) {
    if (text.length > 0) {
      findings.push({
        id: 'verified-positive-terms',
        severity: 'yellow',
        tag: '暂未命中常见限制',
        excerpt: `“已录入：${text.slice(0, 26)}${text.length > 26 ? '…' : ''}”`,
        plainTranslation:
          '当前录入文本未触发 19 项常见格式限制规则；付款前仍建议把上述承诺留存在支付宝聊天或电子凭证中备查。',
      });
    } else {
      findings.push({
        id: 'no-written-terms',
        severity: 'yellow',
        tag: '未见书面细则',
        excerpt: '“尚未录入书面补充协议或小字限制”',
        plainTranslation:
          '未明确写出的限制不代表不存在；付款前建议通过支付宝聊天或电子凭证留存退费、有效期和加价规则。',
      });
    }
    findings.push({
      id: 'prepaid-custody-risk',
      severity: 'yellow',
      tag: '预付资金沉淀风险',
      excerpt: `“需一次性预付 ¥${input.rechargeAmount}，约 ${math.breakEvenMonths} 个月回本”`,
      plainTranslation:
        '预付储值意味着提前锁定后续消费周期，建议结合自身居住稳定度与门店经营稳健度综合权衡。',
    });
  }

  const fallbackQuestionsByScene: Record<SceneId, string[]> = {
    hair: [
      '以后常用发型师调岗或升级后，换人剪发会有额外点名费/总监加价吗？',
      '卡里剩余零头不够剪一次时，允许直接支付宝扫码补差价清卡吗？',
      '若 1 年内因工作调动搬家，剩下没用完的本金能否按比例退回？',
    ],
    gym: [
      '合同里是否写明门店装修或停业超过几天可顺延卡期或退回余款？',
      '中途伤病或异地工作调动，停卡/转卡具体按什么标准收费？',
      '门店是否支持支付宝「先享后付」或按月结算方案，先试练 1 个月再转长卡？',
    ],
    nail: [
      '卸甲、建构、贴片和热门款式，能直接按会员价从卡里全额扣除吗？',
      '周末和节假日预约需要提前几天？会员与线上团购预约规则有区别吗？',
      '如果后续想退卡，已消费次数是按折后价还是门市原价核算？',
    ],
    food: [
      '门店内所有饮品、加料及新品套餐都能用卡内余额同比例抵扣吗？',
      '节假日高峰期和线上自提点单能不能正常使用这张储值卡？',
      '余额有效期是长期有效还是有限期，同城其他门店是否支持通兑？',
    ],
    car: [
      '精洗、打蜡、SUV 加价及节假日调整期间，卡内能否正常按原约定使用？',
      '这张卡是否绑定单一车牌号，家人车辆能否共同使用？',
      '卡内余款不足一次洗车时，能否通过支付宝补差价直接核销清卡？',
    ],
    other: [
      '退卡规则是按剩余本金比例退，还是把已消费次数按门市原价倒扣？',
      '是否存在最低消费、节假日限制或高阶服务另行加价等隐性门槛？',
      '能否把口头承诺的折扣、有效期和退卡规则在支付宝聊天/电子凭证里文字确认？',
    ],
  };

  for (const q of fallbackQuestionsByScene[input.scene]) {
    if (questions.length >= 3) break;
    if (!questions.includes(q)) {
      questions.push(q);
    }
  }

  return {
    findings: findings.slice(0, 4),
    questions: questions.slice(0, 3),
    exemptedCount,
    allMatchedRuleIds: matched.map((m) => m.rule.id),
  };
}
