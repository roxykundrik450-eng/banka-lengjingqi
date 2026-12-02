import type { CardInput, CardType, SceneId } from '../types';
import {
  parseClaimedDiscountFromText,
  parseValidityMonthsFromText,
} from './math';

export interface NluParseResult {
  parsed: Partial<CardInput>;
  chips: string[];
}

const SCENE_KEYWORDS: { id: SceneId; label: string; regex: RegExp }[] = [
  { id: 'hair', label: '理发', regex: /理发|剪发|美发|造型|烫染|tony|洗剪吹/i },
  { id: 'gym', label: '健身', regex: /健身|私教|游泳|瑜伽|普拉提|铁馆|撸铁/ },
  { id: 'nail', label: '美甲', regex: /美甲|美睫|美容|护肤|spa|卸甲|建构/i },
  { id: 'food', label: '餐饮', regex: /奶茶|咖啡|餐饮|火锅|面馆|烘焙|饮品/ },
  { id: 'car', label: '洗车', regex: /洗车|养车|贴膜|打蜡|汽车美容/ },
];

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * 提取真正的限制条款片段（不把“我今天去洗车、单次50”等纯口述背景透传成条款误报）
 */
function extractRelevantTerms(text: string): string {
  const parts = text
    .split(/[，,。；;、\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauseHintRe =
    /退|转|有效|过期|逾期|到期|解释权|手续费|另加|另算|另付|另收|不包|不含|顺延|节假日|周末|定金|原价|赠金|同享|耗尽|续充|本人|单店|爽约|最低|基础|今日特|今天特|最后\d+个?名额|明天涨价|停卡|永久|随时/;

  const kept = parts.filter((p) => clauseHintRe.test(p));
  return kept.join('、');
}

/**
 * 端侧零 Key「一句话极速拆账」槽位解析器
 * 修复：加 (?!\d) 防回溯吞数；支持一年N次/每N周M次/M个月N次；支持无“共”计次包与“打75折”
 */
export function parseQuickUtterance(rawText: string): NluParseResult {
  const text = rawText.trim();
  if (!text) return { parsed: {}, chips: [] };

  const parsed: Partial<CardInput> = {};
  const chips: string[] = [];

  // 1. 识别场景
  for (const s of SCENE_KEYWORDS) {
    if (s.regex.test(text)) {
      parsed.scene = s.id;
      chips.push(`场景:${s.label}`);
      break;
    }
  }

  // 2. 识别卡型
  const isTimePass = /年卡|季卡|月卡|半年卡|无限卡|通卡|畅练/.test(text);
  if (isTimePass) {
    parsed.cardType = 'time_pass' as CardType;
    chips.push('卡型:时段无限卡');
  } else if (/充|储值|送|买\d+次/.test(text)) {
    parsed.cardType = 'stored_value' as CardType;
  }

  // 3. 识别单次原价（优先“单次/每次/体验价/一次”）
  const explicitSingleMatch = text.match(
    /(?:单次|每次|体验价?|剪一次|洗一次|做一次|一次)\s*(?:原价|大约|约)?\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)\s*(?:元|块)?/,
  );
  const fallbackOriginalSingle = !isTimePass
    ? text.match(/原价\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)\s*(?:元|块)?/)
    : null;
  const singleHit = explicitSingleMatch ?? fallbackOriginalSingle;
  if (singleHit) {
    parsed.singlePrice = Number(singleHit[1]);
    chips.push(`单次¥${parsed.singlePrice}`);
  }

  // 4. 识别买X次送Y次计次套餐（支持省略“共/总计”直接写 "1000元"）
  const visitPackMatch = text.match(
    /(?:买|办|充)\s*(\d+)\s*次\s*(?:送|赠)\s*(\d+)\s*次/,
  );

  if (visitPackMatch && !isTimePass) {
    const buyCount = Math.max(1, Number(visitPackMatch[1]));
    const freeCount = Math.max(0, Number(visitPackMatch[2]));
    const totalCount = buyCount + freeCount;

    const explicitTotalMatch = text.match(
      /(?:共|总计|实付|合计|现价|只要|花了)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)\s*(?:元|块)?/,
    );
    let totalPay = explicitTotalMatch ? Number(explicitTotalMatch[1]) : 0;

    if (!totalPay) {
      // 匹配未被“单次/每次/原价”前缀修饰的金额数字
      const cleaned = text
        .replace(visitPackMatch[0], ' ')
        .replace(
          /(?:单次|每次|体验价?|原价)\s*[¥￥]?\s*\d+(?:\.\d+)?\s*(?:元|块)?/g,
          ' ',
        );
      const plainYuan = cleaned.match(/[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)\s*(?:元|块)/);
      if (plainYuan) {
        totalPay = Number(plainYuan[1]);
      } else if (parsed.singlePrice) {
        totalPay = parsed.singlePrice * buyCount;
      }
    }

    if (totalPay > 0) {
      parsed.rechargeAmount = totalPay;
      const unitRef = parsed.singlePrice ?? round2(totalPay / buyCount);
      if (!parsed.singlePrice) {
        parsed.singlePrice = unitRef;
        chips.push(`单次¥${unitRef}`);
      }
      parsed.bonusAmount = round2(Math.max(0, totalCount * unitRef - totalPay));
      chips.push(`买${buyCount}送${freeCount}次`);
      chips.push(`实付¥${parsed.rechargeAmount}`);
    }
  } else {
    // 5. 常规充值与赠送（加 (?!\d) 杜绝 “送12个月” 回溯截取 “1”）
    const rechargeBonusMatch = text.match(
      /(?:充|充值|预存)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)\s*(?:元|块)?\s*(?:送|赠|赠送)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)(?!\s*(?:个?月|天|日|年|次|折))/,
    );
    if (rechargeBonusMatch) {
      parsed.rechargeAmount = Number(rechargeBonusMatch[1]);
      parsed.bonusAmount = Number(rechargeBonusMatch[2]);
      chips.push(`充¥${parsed.rechargeAmount}`);
      if (parsed.bonusAmount > 0) {
        chips.push(`送¥${parsed.bonusAmount}`);
      }
    } else {
      const rechargeOnly = text.match(
        /(?:充|充值|预存|现价|办卡|只要|花了)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)(?!\s*(?:个?月|天|日|年|次|折))\s*(?:元|块)?/,
      );
      if (rechargeOnly) {
        parsed.rechargeAmount = Number(rechargeOnly[1]);
        parsed.bonusAmount = 0;
        chips.push(`实付¥${parsed.rechargeAmount}`);
      } else if (isTimePass) {
        const passPriceMatch = text.match(
          /(?:两年|一年|半年|年卡|季卡|月卡|无限卡)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)|[¥￥](\d{3,5})(?!\d)/,
        );
        if (passPriceMatch) {
          parsed.rechargeAmount = Number(
            passPriceMatch[1] ?? passPriceMatch[2],
          );
          parsed.bonusAmount = 0;
          chips.push(`卡费¥${parsed.rechargeAmount}`);
        }
      }
    }
  }

  // 6. 识别会员单次减免
  const discountPerVisitMatch = text.match(
    /(?:单次|每次)\s*(?:立?减|优惠)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)/,
  );
  if (discountPerVisitMatch && parsed.singlePrice) {
    const off = Number(discountPerVisitMatch[1]);
    if (off > 0 && off < parsed.singlePrice) {
      parsed.memberPerVisitPrice = round2(parsed.singlePrice - off);
      chips.push(`折后单次¥${parsed.memberPerVisitPrice}`);
    }
  } else {
    const memberPriceMatch = text.match(
      /(?:会员价|折后价|会员每次)\s*[¥￥]?\s*(\d+(?:\.\d+)?)(?!\d)/,
    );
    if (memberPriceMatch) {
      parsed.memberPerVisitPrice = Number(memberPriceMatch[1]);
      chips.push(`会员单次¥${parsed.memberPerVisitPrice}`);
    }
  }

  // 7. 识别去店频次（支持 一年N次 / 每W周N次 / M个月N次 / 每N个月[1一]次）
  const perYearN = text.match(/(?:每|一)年\s*[去剪练洗来做吃]?\s*(\d+)\s*次/);
  const everyWWeeksN = text.match(
    /(?:每|大概|约)?\s*(\d+)?\s*周\s*[去剪练洗来做吃]?\s*(\d+|[一两])\s*次/,
  );
  const mMonthsN = text.match(
    /(?:每|大概|约)?\s*(\d+(?:\.\d+)?)\s*个?月\s*[去剪练洗来做吃]?\s*(\d+|[1一两])\s*次/,
  );

  if (perYearN) {
    const n = Math.max(1, Number(perYearN[1]));
    parsed.monthsPerVisit = round2(12 / n);
    chips.push(`每年${n}次`);
  } else if (/一周[1一]次|每周[1一]次/.test(text)) {
    parsed.monthsPerVisit = 0.25;
    chips.push('每周1次');
  } else if (everyWWeeksN) {
    const weeks = Math.max(1, Number(everyWWeeksN[1] ?? 1));
    const rawN = everyWWeeksN[2];
    const times = rawN === '一' ? 1 : rawN === '两' ? 2 : Math.max(1, Number(rawN));
    parsed.monthsPerVisit = round2((0.25 * weeks) / times);
    chips.push(`每${weeks}周${times}次`);
  } else if (mMonthsN) {
    const months = Math.max(0.1, Number(mMonthsN[1]));
    const rawN = mMonthsN[2];
    const times = rawN === '一' ? 1 : rawN === '两' ? 2 : Math.max(1, Number(rawN));
    parsed.monthsPerVisit = round2(months / times);
    chips.push(`${months}月${times}次`);
  } else if (/每月[1一]次|一个月[1一]次/.test(text)) {
    parsed.monthsPerVisit = 1;
    chips.push('每月1次');
  }

  // 8. 识别折扣（支持“打75折 / 享7折”）
  const claimed = parseClaimedDiscountFromText(text);
  if (claimed) {
    parsed.claimedDiscount = claimed;
    chips.push(`折扣${claimed}折`);
    if (
      !isTimePass &&
      (parsed.bonusAmount ?? 0) === 0 &&
      !parsed.memberPerVisitPrice &&
      parsed.singlePrice &&
      /(?:打|享|会员)\s*[1-9](?:\d|\.\d{1,2})?\s*折/.test(text) &&
      !/喊|宣称|口头/.test(text)
    ) {
      parsed.memberPerVisitPrice = round2((parsed.singlePrice * claimed) / 10);
      chips.push(`折后单次¥${parsed.memberPerVisitPrice}`);
    }
  }

  // 9. 识别有效期（支持“年卡1580送2个月”与“充1000送12个月”）
  let validity = parseValidityMonthsFromText(text);
  const extraMonthsMatch = text.match(/送\s*(\d+)\s*个?月/);
  if (extraMonthsMatch) {
    if (isTimePass) {
      const baseMonths = validity ?? 12;
      validity = baseMonths + Number(extraMonthsMatch[1]);
    } else if (!validity) {
      validity = Number(extraMonthsMatch[1]);
    }
  }
  if (validity) {
    parsed.validityMonths = validity;
    chips.push(`有效期${validity}月`);
  }

  // 仅保留条款相关分句，不把纯口述背景透传为条款误报
  parsed.termsText = extractRelevantTerms(text);

  const sceneObj = SCENE_KEYWORDS.find((s) => s.id === parsed.scene);
  const sceneLabel = sceneObj ? sceneObj.label : '门店';
  if (parsed.rechargeAmount) {
    parsed.title =
      parsed.bonusAmount && parsed.bonusAmount > 0
        ? `${sceneLabel}充 ${parsed.rechargeAmount} 送 ${parsed.bonusAmount} 方案`
        : `${sceneLabel} ¥${parsed.rechargeAmount} 方案`;
  }

  return { parsed, chips };
}
