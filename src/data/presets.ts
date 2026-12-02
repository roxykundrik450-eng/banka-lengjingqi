import type { PresetScenario, SceneId } from '../types';

export const SCENE_OPTIONS: { id: SceneId; label: string; emoji: string }[] = [
  { id: 'hair', label: '理发', emoji: '💇' },
  { id: 'gym', label: '健身', emoji: '🏋️' },
  { id: 'nail', label: '美甲', emoji: '💅' },
  { id: 'food', label: '餐饮', emoji: '🧋' },
  { id: 'car', label: '洗车', emoji: '🚗' },
  { id: 'other', label: '其他', emoji: '💳' },
];

export const QUICK_CLAUSE_PILLS: { label: string; snippet: string }[] = [
  { label: '不退不转', snippet: '储值卡一经办理不退不转' },
  { label: '有效期1年', snippet: '有效期12个月，过期清零' },
  { label: '最终解释权', snippet: '本店保留最终解释权' },
  { label: '节假日限用', snippet: '周末及法定节假日限用' },
  { label: '另行收费', snippet: '高阶服务及耗材另行计费' },
  { label: '转卡收手续费', snippet: '转卡收取20%手续费' },
  { label: '装修不顺延', snippet: '门店装修停业不顺延' },
  { label: '限时特惠', snippet: '今日6折特惠明天恢复原价' },
];

export const FREQUENCY_CHIPS: { label: string; monthsPerVisit: number }[] = [
  { label: '每周1次', monthsPerVisit: 0.25 },
  { label: '每2周1次', monthsPerVisit: 0.5 },
  { label: '每月1次', monthsPerVisit: 1 },
  { label: '1.5月/次', monthsPerVisit: 1.5 },
  { label: '2月/次', monthsPerVisit: 2 },
];

export const NLU_SAMPLE_UTTERANCES: { label: string; text: string }[] = [
  {
    label: '试试口述：洗车300送200',
    text: '洗车单次50，充300送200，每周洗1次，余额永久有效随时可退',
  },
];

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    key: 'preset-hair-tony',
    emoji: '💇',
    shortTitle: '理发店 Tony 劝充 500 送 188',
    offerLine: '单次 ¥98 · 充 500 当 688 · 宣称今日 6 折',
    input: {
      id: 'preset-hair-tony',
      title: '理发店 500 送 188 储值卡',
      scene: 'hair',
      cardType: 'stored_value',
      singlePrice: 98,
      rechargeAmount: 500,
      bonusAmount: 188,
      claimedDiscount: 6.0,
      monthsPerVisit: 1.5,
      validityMonths: 12,
      defaultExitVisits: 2,
      termsText:
        '特价储值卡一经办理不退不转、有效期 12 个月、总监剪发另加 ¥30、本店保留最终解释权',
    },
  },
  {
    key: 'preset-gym-1980',
    emoji: '🏋️',
    shortTitle: '健身房 ¥1980 两年无限卡',
    offerLine: '单次 ¥120 · 原年卡 3680 现两年 1980',
    input: {
      id: 'preset-gym-1980',
      title: '健身房 1980 元两年无限卡',
      scene: 'gym',
      cardType: 'time_pass',
      singlePrice: 120,
      rechargeAmount: 1980,
      bonusAmount: 0,
      monthsPerVisit: 0.25,
      validityMonths: 24,
      defaultExitVisits: 10,
      isGymDecayPreset: true,
      termsText:
        '年卡原价 ¥3680 现价 ¥1980 两年；开卡超 7 日概不退款、转卡收取 20% 手续费、门店装修停业不顺延',
    },
  },
  {
    key: 'preset-nail-1000',
    emoji: '💅',
    shortTitle: '美甲店充 1000 送 300 会员卡',
    offerLine: '单次 ¥138 · 充 1000 送 300 且单次减 ¥20',
    input: {
      id: 'preset-nail-1000',
      title: '美甲店 1000 送 300 会员卡',
      scene: 'nail',
      cardType: 'stored_value',
      singlePrice: 138,
      rechargeAmount: 1000,
      bonusAmount: 300,
      memberPerVisitPrice: 118,
      monthsPerVisit: 1.0,
      defaultExitVisits: 3,
      termsText:
        '单次减 ¥20；卸甲与建构加固另行计费、周末节假日限用、余额耗尽前不支持退费',
    },
  },
];
