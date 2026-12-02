import { useEffect, useRef, useState } from 'react';
import { AnalyzingStepper } from './components/AnalyzingStepper';
import { CompareLedger } from './components/CompareLedger';
import { Header } from './components/Header';
import { InputCard, type InputMode } from './components/InputCard';
import { PresetBar } from './components/PresetBar';
import { ReportReceipt } from './components/ReportReceipt';
import { SettingsDrawer } from './components/SettingsDrawer';
import { Toast } from './components/Toast';
import {
  analyzeCustomWithOptionalAi,
  analyzeImageWithAi,
  hasConfiguredAiKey,
} from './engine/aiClient';
import { runLocalAnalysis } from './engine/analyzer';
import type {
  AnalysisReport,
  CardInput,
  PresetScenario,
  SavedRecord,
} from './types';
import { parseDeepLinkParams } from './utils/exportReceipt';

const LEDGER_STORAGE_KEY = 'banka_compare_ledger_v1';

const DEFAULT_FORM: CardInput = {
  title: '理发充卡方案',
  scene: 'hair',
  cardType: 'stored_value',
  singlePrice: 98,
  rechargeAmount: 500,
  bonusAmount: 188,
  monthsPerVisit: 1.5,
  termsText: '',
};

function migrateSavedRecord(rawItem: unknown): SavedRecord | null {
  if (!rawItem || typeof rawItem !== 'object') return null;
  const item = rawItem as Partial<SavedRecord>;
  if (!item.report || !item.report.input) return null;
  // 若来自早期版本缺少 trace / pushbacks 字段，用本地精算引擎原地重建防止崩溃
  const hydratedReport =
    Array.isArray(item.report.trace) && Array.isArray(item.report.pushbacks)
      ? item.report
      : runLocalAnalysis(item.report.input, item.report.engineSource ?? 'local');
  return {
    id: item.id ?? hydratedReport.id,
    savedAt: item.savedAt ?? Date.now(),
    title: item.title ?? hydratedReport.input.title,
    scene: item.scene ?? hydratedReport.input.scene,
    verdict: item.verdict ?? hydratedReport.verdict,
    verdictBadge: item.verdictBadge ?? hydratedReport.verdictBadge,
    effectiveDiscount:
      item.effectiveDiscount ?? hydratedReport.math.effectiveDiscount,
    breakEvenVisits: item.breakEvenVisits ?? hydratedReport.math.breakEvenVisits,
    breakEvenMonths: item.breakEvenMonths ?? hydratedReport.math.breakEvenMonths,
    redClauseCount:
      item.redClauseCount ??
      hydratedReport.clauses.filter((c) => c.severity === 'red').length,
    rechargeAmount:
      item.rechargeAmount ?? hydratedReport.input.rechargeAmount,
    report: hydratedReport,
  };
}

function loadSavedLedger(): SavedRecord[] {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(migrateSavedRecord)
      .filter((x): x is SavedRecord => x !== null)
      .slice(0, 3);
  } catch {
    return [];
  }
}

export function App() {
  const [mode, setMode] = useState<InputMode>('manual');
  const [form, setForm] = useState<CardInput>(DEFAULT_FORM);
  const [activePresetKey, setActivePresetKey] = useState<string | null>(null);
  const [isInputCollapsed, setIsInputCollapsed] = useState(false);

  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState('');
  const [photoErrorMsg, setPhotoErrorMsg] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeStep, setAnalyzeStep] = useState(0);
  const [report, setReport] = useState<AnalysisReport | null>(null);

  const [ledger, setLedger] = useState<SavedRecord[]>(() => loadSavedLedger());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasAiKey, setHasAiKey] = useState<boolean>(() => hasConfiguredAiKey());
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const receiptAnchorRef = useRef<HTMLDivElement | null>(null);
  const analysisRunIdRef = useRef(0);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // 阿宝 Skill 卡片 URL Query / Hash 协议自动唤起
  useEffect(() => {
    const deepInput = parseDeepLinkParams(
      window.location.search,
      window.location.hash,
    );
    if (deepInput) {
      setForm(deepInput);
      const instantReport = runLocalAnalysis(deepInput, 'local');
      setReport(instantReport);
      setIsInputCollapsed(true);
    }
  }, []);

  const persistLedger = (next: SavedRecord[]) => {
    setLedger(next);
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const scrollToReceipt = () => {
    window.setTimeout(() => {
      receiptAnchorRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 50);
  };

  // 诚实执行分流：本地确定性计算毫秒瞬出（不演伪加载）；仅远程 AI 调用时展示实时推理进度
  const runInstantLocal = (input: CardInput, aiNote?: string) => {
    analysisRunIdRef.current += 1;
    setIsAnalyzing(false);
    const localReport = runLocalAnalysis(input, 'local', aiNote);
    setReport(localReport);
    setIsInputCollapsed(true);
    scrollToReceipt();
  };

  const runRemoteAiWithStepper = async (
    computeReport: () => Promise<AnalysisReport | null>,
  ) => {
    const runId = ++analysisRunIdRef.current;
    setIsAnalyzing(true);
    setAnalyzeStep(0);

    const stepTimer1 = window.setTimeout(() => {
      if (analysisRunIdRef.current === runId) setAnalyzeStep(1);
    }, 450);
    const stepTimer2 = window.setTimeout(() => {
      if (analysisRunIdRef.current === runId) setAnalyzeStep(2);
    }, 1100);

    try {
      const finalReport = await computeReport();
      if (analysisRunIdRef.current !== runId) return;
      if (finalReport) {
        setAnalyzeStep(3);
        setReport(finalReport);
        setIsInputCollapsed(true);
        scrollToReceipt();
      }
    } finally {
      window.clearTimeout(stepTimer1);
      window.clearTimeout(stepTimer2);
      if (analysisRunIdRef.current === runId) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleSelectPreset = (preset: PresetScenario) => {
    setActivePresetKey(preset.key);
    setMode('manual');
    setForm({ ...preset.input });
    runInstantLocal(preset.input);
  };

  const handleDemoPosterAnalyze = (preset: PresetScenario) => {
    setActivePresetKey(preset.key);
    setForm({ ...preset.input });
    runInstantLocal(
      preset.input,
      '离线坐标框选演示：已从立牌样图定位小字条款并由本地精算引擎完成测算',
    );
  };

  const handleSubmitManual = (overrideInput?: CardInput) => {
    const target = overrideInput ?? form;
    if (!target.singlePrice || target.singlePrice <= 0) {
      showToast('请填写正确的单次原价');
      return;
    }
    if (!target.rechargeAmount || target.rechargeAmount <= 0) {
      showToast('请填写正确的充值金额');
      return;
    }
    if (!target.monthsPerVisit || target.monthsPerVisit <= 0) {
      showToast('请填写预计几个月去 1 次');
      return;
    }
    if (
      target.cardType === 'stored_value' &&
      target.memberPerVisitPrice !== undefined &&
      target.memberPerVisitPrice > target.singlePrice
    ) {
      showToast('会员折后单次价不应高于单次原价');
      return;
    }

    setActivePresetKey(null);
    const cleanInput: CardInput = {
      ...target,
      id: undefined,
      bonusAmount:
        target.cardType === 'time_pass'
          ? 0
          : Math.max(0, target.bonusAmount || 0),
    };

    if (hasAiKey) {
      void runRemoteAiWithStepper(() =>
        analyzeCustomWithOptionalAi(cleanInput),
      );
    } else {
      runInstantLocal(cleanInput);
    }
  };

  const handleSubmitPhoto = () => {
    if (!imagePreviewUrl) {
      showToast('请先拍摄或上传充卡海报/小字图片');
      return;
    }
    setActivePresetKey(null);
    setPhotoErrorMsg(null);
    void runRemoteAiWithStepper(async () => {
      const aiRes = await analyzeImageWithAi(imagePreviewUrl, photoNote);
      if (aiRes.ok) {
        setForm(aiRes.data.extractedInput);
        return aiRes.data.report;
      }
      setPhotoErrorMsg(aiRes.errorMessage);
      showToast('视觉识别未成功，请参考提示或对照图片补填数字');
      return null;
    });
  };

  const handleCopyText = async (
    text: string,
    toastLabel = '已复制到剪贴板',
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(toastLabel);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        showToast(toastLabel);
      } catch {
        showToast('请长按文本框手动复制');
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleSaveToLedger = (target: AnalysisReport) => {
    const redClauseCount = target.clauses.filter(
      (c) => c.severity === 'red',
    ).length;
    const record: SavedRecord = {
      id: target.id,
      savedAt: Date.now(),
      title: target.input.title,
      scene: target.input.scene,
      verdict: target.verdict,
      verdictBadge: target.verdictBadge,
      effectiveDiscount: target.math.effectiveDiscount,
      breakEvenVisits: target.math.breakEvenVisits,
      breakEvenMonths: target.math.breakEvenMonths,
      redClauseCount,
      rechargeAmount: target.input.rechargeAmount,
      report: target,
    };

    const deduped = ledger.filter((item) => item.id !== record.id);
    const next = [record, ...deduped].slice(0, 3);
    persistLedger(next);
    showToast('已存入阿宝本地对比账本（最多 3 条）');
  };

  const handleRemoveLedger = (id: string) => {
    persistLedger(ledger.filter((item) => item.id !== id));
    showToast('已从对比账本移除');
  };

  const handleLoadRecord = (savedReport: AnalysisReport) => {
    const safeReport =
      Array.isArray(savedReport.trace) && Array.isArray(savedReport.pushbacks)
        ? savedReport
        : runLocalAnalysis(savedReport.input, savedReport.engineSource ?? 'local');
    setReport(safeReport);
    setForm(safeReport.input);
    setIsInputCollapsed(true);
    setActivePresetKey(null);
    scrollToReceipt();
  };

  const isCurrentReportSaved = report
    ? ledger.some((item) => item.id === report.id)
    : false;

  return (
    <div className="min-h-screen w-full bg-[#FAF8F4] sm:bg-[#F1ECE2] sm:py-5 overflow-x-clip flex flex-col items-center">
      <div className="w-full max-w-[430px] min-h-screen sm:min-h-[calc(100vh-2.5rem)] bg-[#FAF8F4] sm:rounded-[26px] sm:border sm:border-zinc-200/90 sm:shadow-[0_14px_44px_rgba(24,24,27,0.09)] flex flex-col overflow-x-clip">
        <Header
          hasCustomKey={hasAiKey}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <main className="flex-1 pb-3">
          <PresetBar
            activePresetKey={activePresetKey}
            onSelectPreset={handleSelectPreset}
          />

          <InputCard
            mode={mode}
            onModeChange={(m) => {
              setMode(m);
              setPhotoErrorMsg(null);
            }}
            form={form}
            onFormChange={setForm}
            activePresetKey={activePresetKey}
            isCollapsed={Boolean(report) && isInputCollapsed && !isAnalyzing}
            onToggleCollapse={setIsInputCollapsed}
            imagePreviewUrl={imagePreviewUrl}
            onImageChange={(url) => {
              setImagePreviewUrl(url);
              setPhotoErrorMsg(null);
            }}
            photoNote={photoNote}
            onPhotoNoteChange={setPhotoNote}
            photoErrorMsg={photoErrorMsg}
            hasAiKey={hasAiKey}
            onSubmitManual={handleSubmitManual}
            onSubmitPhoto={handleSubmitPhoto}
            onDemoPosterAnalyze={handleDemoPosterAnalyze}
            onOpenSettings={() => setSettingsOpen(true)}
            isAnalyzing={isAnalyzing}
          />

          <div ref={receiptAnchorRef} className="scroll-mt-2">
            {isAnalyzing && <AnalyzingStepper currentStep={analyzeStep} />}

            {!isAnalyzing && report && (
              <ReportReceipt
                report={report}
                isSaved={isCurrentReportSaved}
                onCopyText={handleCopyText}
                onSaveToLedger={handleSaveToLedger}
                onNotify={showToast}
              />
            )}
          </div>

          <CompareLedger
            records={ledger}
            onLoadRecord={handleLoadRecord}
            onRemoveRecord={handleRemoveLedger}
          />
        </main>

        {/* 固定合规声明底栏 */}
        <footer className="mt-auto border-t border-zinc-200/90 bg-[#FAF8F4] px-4 py-3 text-[11px] leading-relaxed text-zinc-500">
          声明：本工具仅基于公开数学测算与消费条款常识提供辅助参考，不构成法律或金融建议，亦不对任何具体商户信用作定性判断，请结合门店实际情况理性决策。
        </footer>
      </div>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(configured) => {
          setHasAiKey(configured);
          showToast(
            configured ? '已保存 AI 接口配置' : '已切换为纯本地零 Key 模式',
          );
        }}
      />

      <Toast message={toastMsg} />
    </div>
  );
}

export default App;
