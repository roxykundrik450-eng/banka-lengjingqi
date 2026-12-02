import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Calculator,
  ImagePlus,
  Trash2,
  AlertCircle,
  Zap,
  ChevronDown,
  ChevronUp,
  Wand2,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import {
  FREQUENCY_CHIPS,
  NLU_SAMPLE_UTTERANCES,
  PRESET_SCENARIOS,
  QUICK_CLAUSE_PILLS,
  SCENE_OPTIONS,
} from '../data/presets';
import {
  compressImageToDataUrl,
  parseUtteranceWithOptionalAi,
} from '../engine/aiClient';
import { formatFrequencyLabel } from '../engine/math';
import { parseQuickUtterance } from '../engine/nlu';
import type { CardInput, CardType, PresetScenario, SceneId } from '../types';

export type InputMode = 'photo' | 'manual';

interface InputCardProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  form: CardInput;
  onFormChange: (next: CardInput) => void;
  activePresetKey: string | null;
  isCollapsed: boolean;
  onToggleCollapse: (collapsed: boolean) => void;
  imagePreviewUrl: string | null;
  onImageChange: (dataUrl: string | null) => void;
  photoNote: string;
  onPhotoNoteChange: (note: string) => void;
  photoErrorMsg: string | null;
  hasAiKey: boolean;
  onSubmitManual: (overrideInput?: CardInput) => void;
  onSubmitPhoto: () => void;
  onDemoPosterAnalyze: (preset: PresetScenario) => void;
  onOpenSettings: () => void;
  isAnalyzing: boolean;
}

interface SamplePosterSpec {
  id: string;
  label: string;
  preset: PresetScenario;
  headline: string;
  subline: string;
  boxes: { label: string; color: 'red' | 'amber'; text: string }[];
}

const SAMPLE_POSTERS: SamplePosterSpec[] = [
  {
    id: 'poster-hair',
    label: '💇 理发店立牌样图',
    preset: PRESET_SCENARIOS[0],
    headline: '周年庆特惠 · 充 ¥500 送 ¥188',
    subline: '当 ¥688 使用 · 今日尊享 6 折（单次原价 ¥98）',
    boxes: [
      { label: '高危1', color: 'red', text: '特价储值卡一经办理不退不转' },
      { label: '高危2', color: 'red', text: '有效期 12 个月 · 总监剪发另加 ¥30' },
      { label: '注意', color: 'amber', text: '本店保留最终解释权' },
    ],
  },
  {
    id: 'poster-gym',
    label: '🏋️ 健身房协议样图',
    preset: PRESET_SCENARIOS[1],
    headline: '限时两年无限卡 ¥1980',
    subline: '原年卡 ¥3680 · 单次体验 ¥120',
    boxes: [
      { label: '高危1', color: 'red', text: '开卡超 7 日概不退款' },
      { label: '高危2', color: 'red', text: '转卡收取 20% 手续费' },
      { label: '高危3', color: 'red', text: '门店装修停业不顺延' },
    ],
  },
];

export function InputCard({
  mode,
  onModeChange,
  form,
  onFormChange,
  activePresetKey,
  isCollapsed,
  onToggleCollapse,
  imagePreviewUrl,
  onImageChange,
  photoNote,
  onPhotoNoteChange,
  photoErrorMsg,
  hasAiKey,
  onSubmitManual,
  onSubmitPhoto,
  onDemoPosterAnalyze,
  onOpenSettings,
  isAnalyzing,
}: InputCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const posterTimerRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [singleDraft, setSingleDraft] = useState(String(form.singlePrice));
  const [rechargeDraft, setRechargeDraft] = useState(String(form.rechargeAmount));
  const [bonusDraft, setBonusDraft] = useState(String(form.bonusAmount));
  const [freqDraft, setFreqDraft] = useState(String(form.monthsPerVisit));
  const [validityDraft, setValidityDraft] = useState(
    form.validityMonths ? String(form.validityMonths) : '',
  );
  const [memberPriceDraft, setMemberPriceDraft] = useState(
    form.memberPerVisitPrice ? String(form.memberPerVisitPrice) : '',
  );

  const [utterance, setUtterance] = useState('');
  const [nluChips, setNluChips] = useState<string[]>([]);
  const [isAiParsingNlu, setIsAiParsingNlu] = useState(false);
  const [showAdvancedTerms, setShowAdvancedTerms] = useState(false);

  const [selectedPosterId, setSelectedPosterId] = useState<string>('poster-hair');
  const [isScanningPoster, setIsScanningPoster] = useState(false);
  const [posterScanned, setPosterScanned] = useState(false);

  // 切出拍照模式、折叠或开始其他测算时立即终止样图定时器，严防跨场景覆写报告
  useEffect(() => {
    if (isCollapsed || mode !== 'photo' || isAnalyzing) {
      if (posterTimerRef.current) {
        window.clearTimeout(posterTimerRef.current);
        posterTimerRef.current = null;
      }
      setIsScanningPoster(false);
    }
  }, [isCollapsed, mode, isAnalyzing]);

  useEffect(() => {
    return () => {
      if (posterTimerRef.current) window.clearTimeout(posterTimerRef.current);
    };
  }, []);

  // 点击顶部预设时清空口述输入框与标签，避免旧口述残留
  useEffect(() => {
    if (activePresetKey) {
      setUtterance('');
      setNluChips([]);
    }
  }, [activePresetKey]);

  useEffect(() => {
    if (/^\d*\.$/.test(singleDraft)) return;
    if (Number(singleDraft || 0) !== form.singlePrice) {
      setSingleDraft(form.singlePrice > 0 ? String(form.singlePrice) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.singlePrice]);

  useEffect(() => {
    if (/^\d*\.$/.test(rechargeDraft)) return;
    if (Number(rechargeDraft || 0) !== form.rechargeAmount) {
      setRechargeDraft(
        form.rechargeAmount > 0 ? String(form.rechargeAmount) : '',
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.rechargeAmount]);

  useEffect(() => {
    if (/^\d*\.$/.test(bonusDraft)) return;
    if (Number(bonusDraft || 0) !== form.bonusAmount) {
      setBonusDraft(String(form.bonusAmount));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.bonusAmount]);

  useEffect(() => {
    if (/^\d*\.$/.test(freqDraft)) return;
    if (Number(freqDraft || 0) !== form.monthsPerVisit) {
      setFreqDraft(form.monthsPerVisit > 0 ? String(form.monthsPerVisit) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.monthsPerVisit]);

  useEffect(() => {
    if (/^\d*\.$/.test(validityDraft) || validityDraft === '0') return;
    const cur = validityDraft === '' ? undefined : Number(validityDraft);
    if (cur !== form.validityMonths) {
      setValidityDraft(form.validityMonths ? String(form.validityMonths) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.validityMonths]);

  useEffect(() => {
    if (/^\d*\.$/.test(memberPriceDraft) || memberPriceDraft === '0') return;
    const cur = memberPriceDraft === '' ? undefined : Number(memberPriceDraft);
    if (cur !== form.memberPerVisitPrice) {
      setMemberPriceDraft(
        form.memberPerVisitPrice ? String(form.memberPerVisitPrice) : '',
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.memberPerVisitPrice]);

  const patchForm = (
    partial: Partial<CardInput>,
    opts?: { resetCrossPreset?: boolean; preserveClaimed?: boolean },
  ) => {
    setNluChips([]);
    const next: CardInput = {
      ...form,
      ...partial,
      id: undefined,
      claimedDiscount: opts?.preserveClaimed ? form.claimedDiscount : undefined,
      defaultExitVisits: undefined,
      isGymDecayPreset: undefined,
    };
    if (opts?.resetCrossPreset) {
      next.memberPerVisitPrice = undefined;
      next.validityMonths = undefined;
    }
    onFormChange(next);
  };

  const handleUtteranceChange = (val: string) => {
    setUtterance(val);
    if (!val.trim()) {
      setNluChips([]);
      onFormChange({
        ...form,
        id: undefined,
        termsText: '',
        claimedDiscount: undefined,
      });
      return;
    }
    const { parsed, chips } = parseQuickUtterance(val);
    setNluChips(chips);
    if (chips.length > 0) {
      onFormChange({
        ...form,
        id: undefined,
        defaultExitVisits: undefined,
        isGymDecayPreset: undefined,
        ...parsed,
        claimedDiscount: parsed.claimedDiscount,
        validityMonths: parsed.validityMonths,
        memberPerVisitPrice: parsed.memberPerVisitPrice,
      });
    }
  };

  const handleAiDeepParse = async () => {
    if (!utterance.trim() || isAiParsingNlu) return;
    setIsAiParsingNlu(true);
    const res = await parseUtteranceWithOptionalAi(utterance);
    setIsAiParsingNlu(false);
    if (res) {
      onFormChange({
        ...form,
        id: undefined,
        defaultExitVisits: undefined,
        isGymDecayPreset: undefined,
        memberPerVisitPrice: undefined,
        claimedDiscount: undefined,
        validityMonths: undefined,
        ...res,
      });
      setNluChips(['AI 深度提取完成']);
    } else {
      setNluChips(['AI 拆解暂未成功，已保留本地正则结果']);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onImageChange(dataUrl);
    } catch {
      onImageChange(null);
    }
  };

  const toggleClausePill = (snippet: string) => {
    const current = form.termsText.trim();
    if (current.includes(snippet)) {
      const cleaned = current
        .replace(snippet, '')
        .replace(/[、，,]{2,}/g, '、')
        .replace(/^[、，,\s]+|[、，,\s]+$/g, '');
      patchForm({ termsText: cleaned }, { preserveClaimed: true });
      return;
    }
    const nextText = current ? `${current}、${snippet}` : snippet;
    patchForm({ termsText: nextText }, { preserveClaimed: true });
  };

  const sceneEmoji =
    SCENE_OPTIONS.find((s) => s.id === form.scene)?.emoji ?? '💳';

  if (isCollapsed) {
    return (
      <section aria-label="已收起的参数摘要" className="px-4 pt-1 pb-2">
        <button
          type="button"
          onClick={() => onToggleCollapse(false)}
          className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200/90 shadow-2xs flex items-center justify-between gap-2 text-left hover:border-zinc-400 transition"
        >
          <div className="flex items-center gap-2 min-w-0 text-[12px] tabular-nums">
            <span className="shrink-0">{sceneEmoji}</span>
            <span className="font-bold text-[#18181B] truncate">
              {form.cardType === 'time_pass'
                ? `卡费 ¥${form.rechargeAmount} · ${form.validityMonths ?? 12}个月`
                : form.bonusAmount > 0
                  ? `充 ¥${form.rechargeAmount} 送 ¥${form.bonusAmount}`
                  : `充 ¥${form.rechargeAmount}`}
              {' · '}单次 ¥{form.singlePrice}
              {' · '}
              {formatFrequencyLabel(form.monthsPerVisit)}
            </span>
          </div>
          <span className="shrink-0 text-[11.5px] font-bold text-zinc-600 inline-flex items-center gap-0.5">
            改参数
            <ChevronDown className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>
    );
  }

  const activePoster =
    SAMPLE_POSTERS.find((p) => p.id === selectedPosterId) ?? SAMPLE_POSTERS[0];

  const handleTriggerPosterDemo = () => {
    if (isAnalyzing || isScanningPoster) return;
    setIsScanningPoster(true);
    setPosterScanned(true);
    if (posterTimerRef.current) window.clearTimeout(posterTimerRef.current);
    posterTimerRef.current = window.setTimeout(() => {
      setIsScanningPoster(false);
      onDemoPosterAnalyze(activePoster.preset);
    }, 1350);
  };

  return (
    <section aria-label="极速自定义输入区" className="px-4 pt-1.5 pb-2.5">
      <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-[0_2px_10px_rgba(24,24,27,0.04)] overflow-visible">
        {/* 分段切换 */}
        <div className="grid grid-cols-2 p-1 bg-zinc-100 border-b border-zinc-200/80 gap-1 rounded-t-2xl">
          <button
            type="button"
            onClick={() => onModeChange('manual')}
            className={`min-h-[42px] rounded-xl text-[12.5px] font-bold flex items-center justify-center gap-1.5 transition ${
              mode === 'manual'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <Calculator className="w-4 h-4" />
            5 秒极速算账
          </button>
          <button
            type="button"
            onClick={() => onModeChange('photo')}
            className={`min-h-[42px] rounded-xl text-[12.5px] font-bold flex items-center justify-center gap-1.5 transition ${
              mode === 'photo'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <Camera className="w-4 h-4" />
            拍照 / 传图照妖
          </button>
        </div>

        {mode === 'photo' ? (
          <div className="p-3.5 space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />

            {!imagePreviewUrl ? (
              <>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFileSelected(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`min-h-[96px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center p-3 text-center cursor-pointer transition ${
                    isDragging
                      ? 'border-[#18181B] bg-zinc-50'
                      : 'border-zinc-300 bg-[#FAF8F4]/70 hover:border-zinc-400'
                  }`}
                >
                  <ImagePlus className="w-5 h-5 text-zinc-700 mb-1" />
                  <p className="text-[12.5px] font-bold text-[#18181B]">
                    拍照 / 上传门店价目表、活动立牌或小字协议
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {hasAiKey
                      ? '已配置视觉模型，上传后自动识别数值与条款'
                      : '离线模式也可上传对照抄录，或试玩下方立牌样图'}
                  </p>
                </div>

                {/* 内置立牌样图照妖镜（明确标注离线坐标框选演示） */}
                <div className="rounded-xl border border-zinc-200 bg-[#FAF8F4] p-3 space-y-2.5">
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-bold text-zinc-700 flex items-center gap-1">
                      <ScanLine className="w-3.5 h-3.5 text-[#DC2626]" />
                      样图照妖镜（离线坐标框选演示 · 免 Key 即玩）
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SAMPLE_POSTERS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          disabled={isScanningPoster || isAnalyzing}
                          onClick={() => {
                            setSelectedPosterId(p.id);
                            setPosterScanned(false);
                          }}
                          className={`min-h-[36px] px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                            selectedPosterId === p.id
                              ? 'bg-[#18181B] text-white border-[#18181B]'
                              : 'bg-white text-zinc-600 border-zinc-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-zinc-300 p-3 space-y-2 relative overflow-hidden">
                    {isScanningPoster && (
                      <div
                        aria-hidden="true"
                        className="absolute left-0 right-0 h-0.5 bg-[#DC2626] shadow-[0_0_8px_2px_rgba(220,38,38,0.65)] z-10 animate-laser-scan"
                      />
                    )}
                    <div className="text-[13px] font-black text-[#18181B]">
                      {activePoster.headline}
                    </div>
                    <div className="text-[11px] text-zinc-600 tabular-nums">
                      {activePoster.subline}
                    </div>
                    <div className="pt-1 border-t border-dashed border-zinc-200 space-y-1">
                      {activePoster.boxes.map((box) => (
                        <div
                          key={box.text}
                          className={`text-[10.5px] px-2 py-1 rounded transition-all ${
                            posterScanned
                              ? box.color === 'red'
                                ? 'border border-[#DC2626] bg-red-50 text-[#DC2626] font-bold'
                                : 'border border-[#D97706] bg-amber-50 text-[#D97706] font-bold'
                              : 'text-zinc-400'
                          }`}
                        >
                          {posterScanned && (
                            <span className="mr-1 font-mono">[{box.label}]</span>
                          )}
                          {box.text}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isScanningPoster || isAnalyzing}
                    onClick={handleTriggerPosterDemo}
                    className="w-full min-h-[44px] rounded-xl bg-[#18181B] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 hover:bg-zinc-800 disabled:opacity-60 active:scale-[0.99] transition"
                  >
                    <ScanLine className="w-4 h-4 text-red-400" />
                    {isScanningPoster
                      ? '正在扫描并框选立牌小字…'
                      : '一键试玩样图照妖镜（框选小字并出单）'}
                  </button>
                  <p className="text-[10.5px] text-zinc-500 text-center">
                    演示样图框选轨迹；点右上角 ⚙️ 填入视觉模型 Key 可识别任意实拍照片
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="relative rounded-xl overflow-hidden border border-zinc-200 bg-zinc-50">
                  <img
                    src={imagePreviewUrl}
                    alt="上传的充卡海报或协议预览"
                    className="w-full max-h-44 object-contain bg-zinc-900/5"
                  />
                  <button
                    type="button"
                    onClick={() => onImageChange(null)}
                    aria-label="删除已选图片"
                    className="absolute top-2 right-2 min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-black/75 text-white text-[12px] font-medium inline-flex items-center justify-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    重选
                  </button>
                </div>

                {hasAiKey ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={photoNote}
                      onChange={(e) => onPhotoNoteChange(e.target.value)}
                      placeholder="补充口述频次（选填，如：每 2 个月剪 1 次）"
                      className="w-full min-h-[44px] px-3 text-[12.5px] rounded-xl border border-zinc-300 bg-[#FAF8F4]/50 focus:bg-white focus:border-[#18181B] focus:outline-none"
                    />
                    {photoErrorMsg && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[12px] text-amber-950 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                        <span>{photoErrorMsg}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={onSubmitPhoto}
                      className="w-full min-h-[48px] rounded-xl bg-[#18181B] text-white font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-50"
                    >
                      <Zap className="w-4 h-4" />
                      {isAnalyzing ? '正在识图拆解…' : 'AI 识别图片并出体检单'}
                    </button>
                  </div>
                ) : (
                  /* 零 Key 离线对照抄录：补全卡型与频次胶囊 */
                  <div className="rounded-xl border border-amber-300/90 bg-amber-50/75 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-amber-950">
                      <span className="font-bold">
                        离线对照模式：照着图片填数字秒算
                      </span>
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="shrink-0 underline font-semibold text-amber-900"
                      >
                        配 Key 自动识图
                      </button>
                    </div>
                    <div className="flex gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          patchForm({ cardType: 'stored_value' }, { resetCrossPreset: true })
                        }
                        className={`flex-1 min-h-[34px] rounded-lg font-bold border ${
                          form.cardType === 'stored_value'
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-white text-zinc-600 border-zinc-200'
                        }`}
                      >
                        充额储值卡
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchForm(
                            { cardType: 'time_pass', bonusAmount: 0 },
                            { resetCrossPreset: true },
                          )
                        }
                        className={`flex-1 min-h-[34px] rounded-lg font-bold border ${
                          form.cardType === 'time_pass'
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-white text-zinc-600 border-zinc-200'
                        }`}
                      >
                        年卡/时段卡
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-bold text-zinc-600 mb-0.5">
                          单次原价
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={singleDraft}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const v = e.target.value;
                            setSingleDraft(v);
                            patchForm({
                              singlePrice: v === '' ? 0 : Number(v),
                            });
                          }}
                          className="w-full min-h-[40px] px-2 rounded-lg border border-zinc-300 bg-white text-[14px] font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-zinc-600 mb-0.5">
                          {form.cardType === 'time_pass' ? '买卡实付' : '充值金额'}
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={rechargeDraft}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRechargeDraft(v);
                            patchForm({
                              rechargeAmount: v === '' ? 0 : Number(v),
                            });
                          }}
                          className="w-full min-h-[40px] px-2 rounded-lg border border-zinc-300 bg-white text-[14px] font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-zinc-600 mb-0.5">
                          {form.cardType === 'time_pass' ? '卡期(月)' : '赠送金额'}
                        </label>
                        {form.cardType === 'time_pass' ? (
                          <input
                            type="number"
                            inputMode="decimal"
                            value={validityDraft}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const v = e.target.value;
                              setValidityDraft(v);
                              patchForm({
                                validityMonths:
                                  v === '' ? undefined : Math.max(1, Number(v)),
                              });
                            }}
                            placeholder="12"
                            className="w-full min-h-[40px] px-2 rounded-lg border border-zinc-300 bg-white text-[14px] font-bold tabular-nums"
                          />
                        ) : (
                          <input
                            type="number"
                            inputMode="decimal"
                            value={bonusDraft}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const v = e.target.value;
                              setBonusDraft(v);
                              patchForm({
                                bonusAmount:
                                  v === '' ? 0 : Math.max(0, Number(v)),
                              });
                            }}
                            className="w-full min-h-[40px] px-2 rounded-lg border border-zinc-300 bg-white text-[14px] font-bold tabular-nums"
                          />
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {FREQUENCY_CHIPS.map((chip) => {
                        const active =
                          Math.abs(form.monthsPerVisit - chip.monthsPerVisit) <
                          0.01;
                        return (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() =>
                              patchForm(
                                { monthsPerVisit: chip.monthsPerVisit },
                                { preserveClaimed: true },
                              )
                            }
                            className={`min-h-[32px] px-1 rounded-lg text-[10px] font-bold border truncate ${
                              active
                                ? 'bg-zinc-900 text-white border-zinc-900'
                                : 'bg-white text-zinc-600 border-zinc-200'
                            }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={form.termsText}
                      onChange={(e) =>
                        patchForm(
                          { termsText: e.target.value },
                          { preserveClaimed: true },
                        )
                      }
                      placeholder="顺手抄下小字（如：不退不转、有效期12个月）"
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-zinc-300 bg-white text-[12px]"
                    />
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => onSubmitManual()}
                      className="w-full min-h-[46px] rounded-xl bg-[#18181B] text-white font-bold text-[14px] flex items-center justify-center gap-2"
                    >
                      <Zap className="w-4 h-4" />
                      5 秒出清醒体检单
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="p-3 space-y-2.5">
            {/* 一句话极速拆账 */}
            <div className="rounded-xl bg-[#FAF8F4] border border-zinc-200/90 p-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label
                  htmlFor="nlu-quick-input"
                  className="text-[11px] font-bold text-[#18181B] flex items-center gap-1"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#D97706]" />
                  一句话 / 语音拆账
                </label>
                {NLU_SAMPLE_UTTERANCES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => handleUtteranceChange(sample.text)}
                    className="min-h-[34px] text-[10.5px] px-2.5 py-1 rounded-full bg-white border border-zinc-200 text-zinc-600 hover:border-zinc-400 shrink-0 font-semibold"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <input
                    id="nlu-quick-input"
                    type="text"
                    value={utterance}
                    onChange={(e) => handleUtteranceChange(e.target.value)}
                    placeholder="例：理发单次98，充500送188喊6折，2个月一次"
                    className="w-full min-h-[38px] pl-2.5 pr-7 py-1 text-[12px] rounded-lg border border-zinc-300 bg-white focus:border-[#18181B] focus:outline-none"
                  />
                  {utterance.length > 0 && (
                    <button
                      type="button"
                      aria-label="清空口述输入"
                      onClick={() => handleUtteranceChange('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-zinc-400 hover:text-zinc-700 flex items-center justify-center text-[12px]"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {hasAiKey && utterance.trim().length > 0 && (
                  <button
                    type="button"
                    disabled={isAiParsingNlu}
                    onClick={handleAiDeepParse}
                    className="shrink-0 min-h-[38px] px-2.5 rounded-lg bg-[#18181B] text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    {isAiParsingNlu ? '解析中' : 'AI拆解'}
                  </button>
                )}
              </div>
              {nluChips.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {nluChips.map((chip) => (
                    <span
                      key={chip}
                      className="px-1.5 py-0.5 rounded bg-emerald-100 text-[#059669] text-[10.5px] font-bold tabular-nums"
                    >
                      ✓ {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 场景 + 卡型（>= 34px 触控） */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11.5px] font-bold text-zinc-700">
                  场景与卡型
                </span>
                <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      patchForm(
                        { cardType: 'stored_value' },
                        { resetCrossPreset: true },
                      )
                    }
                    className={`min-h-[34px] px-2.5 py-1 rounded-md font-semibold transition ${
                      form.cardType === 'stored_value'
                        ? 'bg-white text-[#18181B] shadow-2xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    充额储值卡
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchForm(
                        { cardType: 'time_pass', bonusAmount: 0 },
                        { resetCrossPreset: true },
                      )
                    }
                    className={`min-h-[34px] px-2.5 py-1 rounded-md font-semibold transition ${
                      form.cardType === 'time_pass'
                        ? 'bg-white text-[#18181B] shadow-2xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    年卡/时段卡
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SCENE_OPTIONS.map((opt) => {
                  const selected = form.scene === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const defaultCardType: CardType =
                          opt.id === 'gym' ? 'time_pass' : 'stored_value';
                        patchForm(
                          {
                            scene: opt.id as SceneId,
                            cardType: defaultCardType,
                            bonusAmount:
                              defaultCardType === 'time_pass'
                                ? 0
                                : form.bonusAmount,
                            title: `${opt.label}充卡方案`,
                          },
                          { resetCrossPreset: true },
                        );
                      }}
                      className={`min-h-[42px] rounded-xl text-[12px] font-bold border flex items-center justify-center gap-1.5 transition ${
                        selected
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-[#FAF8F4] text-zinc-700 border-zinc-200 hover:border-zinc-300'
                      }`}
                    >
                      <span className="text-[14px] leading-none">{opt.emoji}</span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 个核心数字框 */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="input-single-price"
                  className="block text-[11px] font-bold text-zinc-600 mb-0.5"
                >
                  单次原价 (元)
                </label>
                <input
                  id="input-single-price"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step="any"
                  value={singleDraft}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSingleDraft(v);
                    const nextSingle = v === '' ? 0 : Number(v);
                    patchForm({ singlePrice: nextSingle });
                  }}
                  placeholder="98"
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-300 bg-[#FAF8F4]/50 text-[15px] font-bold tabular-nums focus:bg-white focus:border-[#18181B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="input-recharge-amount"
                  className="block text-[11px] font-bold text-zinc-600 mb-0.5"
                >
                  本次充值/买卡 (元)
                </label>
                <input
                  id="input-recharge-amount"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step="any"
                  value={rechargeDraft}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const v = e.target.value;
                    setRechargeDraft(v);
                    patchForm({ rechargeAmount: v === '' ? 0 : Number(v) });
                  }}
                  placeholder="500"
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-300 bg-[#FAF8F4]/50 text-[15px] font-bold tabular-nums focus:bg-white focus:border-[#18181B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="input-bonus-amount"
                  className="block text-[11px] font-bold text-zinc-600 mb-0.5"
                >
                  {form.cardType === 'time_pass'
                    ? '卡期/有效期 (月)'
                    : '赠送金额 (元)'}
                </label>
                {form.cardType === 'time_pass' ? (
                  <input
                    id="input-bonus-amount"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    value={validityDraft}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => {
                      if (validityDraft === '' || Number(validityDraft) <= 0) {
                        setValidityDraft('12');
                        patchForm({ validityMonths: 12 });
                      }
                    }}
                    onChange={(e) => {
                      const v = e.target.value;
                      setValidityDraft(v);
                      const num = Number(v);
                      patchForm({
                        validityMonths: v === '' || num <= 0 ? undefined : num,
                      });
                    }}
                    placeholder="12"
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-300 bg-[#FAF8F4]/50 text-[15px] font-bold tabular-nums focus:bg-white focus:border-[#18181B] focus:outline-none"
                  />
                ) : (
                  <input
                    id="input-bonus-amount"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={bonusDraft}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBonusDraft(v);
                      patchForm({
                        bonusAmount: v === '' ? 0 : Math.max(0, Number(v)),
                      });
                    }}
                    placeholder="0"
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-300 bg-[#FAF8F4]/50 text-[15px] font-bold tabular-nums focus:bg-white focus:border-[#18181B] focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="input-months-per-visit"
                  className="block text-[11px] font-bold text-zinc-600 mb-0.5"
                >
                  几个月去 1 次
                </label>
                <input
                  id="input-months-per-visit"
                  type="number"
                  inputMode="decimal"
                  step="0.25"
                  min={0.05}
                  value={freqDraft}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFreqDraft(v);
                    patchForm(
                      { monthsPerVisit: v === '' ? 0 : Number(v) },
                      { preserveClaimed: true },
                    );
                  }}
                  placeholder="1.5"
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-300 bg-[#FAF8F4]/50 text-[15px] font-bold tabular-nums focus:bg-white focus:border-[#18181B] focus:outline-none"
                />
              </div>
            </div>

            {/* 5 枚频次快捷胶囊单行平铺 */}
            <div className="grid grid-cols-5 gap-1">
              {FREQUENCY_CHIPS.map((chip) => {
                const active =
                  Math.abs(form.monthsPerVisit - chip.monthsPerVisit) < 0.01;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() =>
                      patchForm(
                        { monthsPerVisit: chip.monthsPerVisit },
                        { preserveClaimed: true },
                      )
                    }
                    className={`min-h-[34px] px-1 py-0.5 rounded-lg text-[10.5px] font-semibold border transition truncate ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-[#FAF8F4] text-zinc-600 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* 折叠小字条款与进阶参数 */}
            <div className="border border-zinc-200/80 rounded-xl bg-[#FAF8F4]/60 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvancedTerms((v) => !v)}
                className="w-full min-h-[40px] px-3 py-1.5 flex items-center justify-between text-[11.5px] font-bold text-zinc-700"
              >
                <span className="truncate">
                  {form.memberPerVisitPrice
                    ? `已设会员单次¥${form.memberPerVisitPrice}${
                        form.termsText.trim() ? ' · 已填小字' : ''
                      }`
                    : form.termsText.trim()
                      ? `小字已填（${form.termsText.trim().slice(0, 14)}…）`
                      : '+ 补充小字条款 / 折后单次价（选填）'}
                </span>
                {showAdvancedTerms ? (
                  <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
                )}
              </button>

              {showAdvancedTerms && (
                <div className="p-2.5 pt-1.5 space-y-2 border-t border-zinc-200/60">
                  <textarea
                    id="input-terms-text"
                    rows={2}
                    value={form.termsText}
                    onChange={(e) =>
                      patchForm(
                        { termsText: e.target.value },
                        { preserveClaimed: true },
                      )
                    }
                    placeholder="粘贴小字或口头承诺，如：不退不转、有效期12个月、总监另加30"
                    className="w-full px-2.5 py-1.5 text-[12px] leading-relaxed rounded-lg border border-zinc-300 bg-white focus:border-[#18181B] focus:outline-none resize-none"
                  />
                  <div className="flex flex-wrap gap-1">
                    {QUICK_CLAUSE_PILLS.map((pill) => {
                      const checked = form.termsText.includes(pill.snippet);
                      return (
                        <button
                          key={pill.label}
                          type="button"
                          onClick={() => toggleClausePill(pill.snippet)}
                          className={`min-h-[32px] px-2 py-0.5 rounded-lg text-[11px] font-medium border transition ${
                            checked
                              ? 'bg-red-50 text-[#DC2626] border-red-300 font-bold'
                              : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          {checked ? '✓ ' : '+ '}
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>

                  {form.cardType === 'stored_value' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label
                          htmlFor="input-member-price"
                          className="block text-[10.5px] font-bold text-zinc-500 mb-0.5"
                        >
                          会员折后单次价 (选填)
                        </label>
                        <input
                          id="input-member-price"
                          type="number"
                          inputMode="decimal"
                          value={memberPriceDraft}
                          onChange={(e) => {
                            const v = e.target.value;
                            setMemberPriceDraft(v);
                            patchForm({
                              memberPerVisitPrice:
                                v === '' || Number(v) <= 0
                                  ? undefined
                                  : Number(v),
                            });
                          }}
                          placeholder={`默认 ¥${form.singlePrice}`}
                          className="w-full min-h-[38px] px-2 rounded-lg border border-zinc-300 bg-white text-[12.5px] font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="input-validity-opt"
                          className="block text-[10.5px] font-bold text-zinc-500 mb-0.5"
                        >
                          有效期月数 (选填)
                        </label>
                        <input
                          id="input-validity-opt"
                          type="number"
                          inputMode="decimal"
                          value={validityDraft}
                          onChange={(e) => {
                            const v = e.target.value;
                            setValidityDraft(v);
                            patchForm(
                              {
                                validityMonths:
                                  v === '' || Number(v) <= 0
                                    ? undefined
                                    : Number(v),
                              },
                              { preserveClaimed: true },
                            );
                          }}
                          placeholder="不限"
                          className="w-full min-h-[38px] px-2 rounded-lg border border-zinc-300 bg-white text-[12.5px] font-bold tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              className={
                showAdvancedTerms
                  ? 'sticky bottom-2 z-10 pt-1 bg-white/95 backdrop-blur-xs rounded-xl'
                  : ''
              }
            >
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => onSubmitManual()}
                className="w-full min-h-[48px] rounded-xl bg-[#18181B] text-white font-bold text-[14.5px] flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-50 active:scale-[0.99] transition shadow-sm"
              >
                <Zap className="w-4 h-4" />
                {isAnalyzing ? '正在生成清醒体检单…' : '5 秒出清醒体检单'}
              </button>
              <p className="mt-1 text-center text-[10.5px] text-zinc-400">
                点击上方案例或本按钮，0 秒体验完整收银台体检单
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
