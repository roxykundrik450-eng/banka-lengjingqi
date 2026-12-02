import type {
  CardInput,
  CounterPushback,
  MathResult,
  RefusalScripts,
  SceneId,
} from '../types';

const SCENE_NOUN: Record<SceneId, string> = {
  hair: '剪头发',
  gym: '健身锻炼',
  nail: '做美甲',
  food: '吃喝消费',
  car: '洗车养车',
  other: '消费',
};

export function generateRefusalScripts(
  input: CardInput,
  _math: MathResult,
): RefusalScripts {
  const action = SCENE_NOUN[input.scene];
  const recharge = Math.round(input.rechargeAmount);
  const single = Math.round(input.singlePrice);

  // 动态安全门槛，保证永远低于本次充值额，避免充200时说出“超过300才报备”穿帮
  const dynamicThreshold = Math.max(
    100,
    Math.floor(recharge / 2 / 50) * 50,
  );

  return {
    polite: `谢谢推荐呀，今天我先单次付 ¥${single} ${action}，最近工作排班和住处还没完全固定下来，先体验几回再考虑长期办卡。`,
    excuse: `真不好意思，家里有约定超过 ¥${dynamicThreshold} 的预付充值都要回家先商量确认，而且我出差多怕用不完浪费，今天先结单次哈。`,
    humor: `哈哈上次我办的卡搬家后还有半张没花完呢，现在看到 ¥${recharge} 的卡手都有点抖，咱先按单次交朋友处着，合适我肯定常来！`,
  };
}

/**
 * 收银台「店员追击 1 秒反杀」：严格依据条款审计引擎输出（避免豁免/截断打架）
 */
export function generatePushbackCounters(
  input: CardInput,
  math: MathResult,
  allMatchedRuleIds: string[],
): CounterPushback[] {
  const hasNoTransfer = allMatchedRuleIds.includes('no-transfer');
  const hasDeposit = allMatchedRuleIds.includes('deposit-nonrefundable');
  const hasNoRefund = allMatchedRuleIds.includes('no-refund');

  return [
    {
      id: 'last-day',
      trigger: '“今天最后一天特价，明天恢复原价！”',
      reply: `“没关系呀，如果明天真恢复原价我下次单次付也挺自在，不用为了赶今天这波硬囤 ${math.breakEvenMonths} 个月的消费额度~”`,
    },
    {
      id: 'share-family',
      trigger: '“用不完可以给朋友家人刷呀！”',
      reply: hasNoTransfer
        ? '“我刚刚扫了眼小字写着‘仅限本人/不转’，口头说能共用，万一换店员不认就尴尬了，还是单次结算最省心。”'
        : '“大家住得分散、作息也不同，凑在一起消费太麻烦了；而且真要退卡还得问清扣费规则，我还是只付自己今天这次。”',
    },
    {
      id: 'lock-deposit',
      trigger: '“先交 100 定金帮你锁住名额！”',
      reply: hasDeposit || hasNoRefund
        ? '“交易常识里‘定金’一般不退，没完全确定前我真不敢先交定金锁钱，等我回去考虑好确定要办再来直接付全款。”'
        : '“不用锁名额啦，我不想把定金压在店里，今天先结单次 ¥' +
          Math.round(input.singlePrice) +
          '，有缘常来再办也不迟。”',
    },
  ];
}
