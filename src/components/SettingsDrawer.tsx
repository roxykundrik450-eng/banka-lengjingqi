import { useEffect, useRef, useState } from 'react';
import { X, RotateCcw, Check, Wifi } from 'lucide-react';
import {
  getEffectiveAiConfig,
  saveAiConfig,
  testAiConnection,
} from '../engine/aiClient';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  onSaved: (hasKey: boolean) => void;
}

const PROVIDER_TEMPLATES = [
  {
    label: '阿里百炼 Qwen-VL',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-plus',
  },
  {
    label: 'DeepSeek（仅文本增强）',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-VL-72B-Instruct',
  },
];

export function SettingsDrawer({ open, onClose, onSaved }: SettingsDrawerProps) {
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const testRunRef = useRef(0);

  useEffect(() => {
    testRunRef.current += 1;
    setTesting(false);
    if (open) {
      const cfg = getEffectiveAiConfig();
      setBaseUrl(cfg.baseUrl);
      setApiKey(cfg.apiKey);
      setModel(cfg.model);
      setTestResult(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSave = () => {
    const cleanKey = apiKey.trim();
    saveAiConfig({
      baseUrl:
        baseUrl.trim() || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: cleanKey,
      model: model.trim() || 'qwen-vl-plus',
    });
    onSaved(cleanKey.length > 0);
    onClose();
  };

  const handleReset = () => {
    saveAiConfig({
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: '',
      model: 'qwen-vl-plus',
    });
    const cfg = getEffectiveAiConfig();
    setBaseUrl(cfg.baseUrl);
    setApiKey(cfg.apiKey);
    setModel(cfg.model);
    setTestResult(null);
    onSaved(cfg.apiKey.length > 0);
  };

  const handleTest = async () => {
    const runId = ++testRunRef.current;
    setTesting(true);
    setTestResult(null);
    const res = await testAiConnection({
      baseUrl:
        baseUrl.trim() || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey,
      model: model.trim() || 'qwen-vl-plus',
    });
    if (testRunRef.current !== runId) return;
    setTesting(false);
    setTestResult(res);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="可选 AI 模型配置"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[406px] bg-white rounded-2xl border border-zinc-200 p-4 shadow-xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
          <div>
            <h2 className="text-[15px] font-black text-[#18181B]">
              可选 AI 识图与语义增强配置
            </h2>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              不填也可 100% 用本地双核精算；Key 仅存当前浏览器，建议使用低额度 Key
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 快捷服务商模板 */}
        <div className="flex flex-wrap gap-1.5">
          {PROVIDER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => {
                setBaseUrl(tpl.baseUrl);
                setModel(tpl.model);
                setTestResult(null);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F4] border border-zinc-200 text-[11px] font-bold text-zinc-700 hover:border-zinc-400"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          <div>
            <label
              htmlFor="ai-base-url"
              className="block text-[11.5px] font-bold text-zinc-700 mb-1"
            >
              Base URL（OpenAI 兼容接口）
            </label>
            <input
              id="ai-base-url"
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
              className="w-full min-h-[40px] px-3 rounded-xl border border-zinc-300 text-[12px] font-mono focus:border-[#18181B] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ai-api-key"
              className="block text-[11.5px] font-bold text-zinc-700 mb-1"
            >
              API Key
            </label>
            <input
              id="ai-api-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full min-h-[40px] px-3 rounded-xl border border-zinc-300 text-[12px] font-mono focus:border-[#18181B] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ai-model-name"
              className="block text-[11.5px] font-bold text-zinc-700 mb-1"
            >
              模型名称（识图建议 qwen-vl-plus）
            </label>
            <input
              id="ai-model-name"
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="qwen-vl-plus"
              className="w-full min-h-[40px] px-3 rounded-xl border border-zinc-300 text-[12px] font-mono focus:border-[#18181B] focus:outline-none"
            />
          </div>
        </div>

        {testResult && (
          <div
            className={`rounded-lg px-3 py-2 text-[11.5px] font-bold ${
              testResult.ok
                ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                : 'bg-red-50 text-[#DC2626] border border-red-200'
            }`}
          >
            {testResult.message}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] px-3 rounded-xl border border-zinc-300 text-zinc-700 text-[12px] font-bold inline-flex items-center justify-center gap-1 hover:bg-zinc-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            清除
          </button>
          <button
            type="button"
            disabled={testing}
            onClick={handleTest}
            className="min-h-[44px] px-3 rounded-xl border border-zinc-300 text-[#18181B] text-[12px] font-bold inline-flex items-center justify-center gap-1 hover:bg-zinc-50 disabled:opacity-50"
          >
            <Wifi className="w-3.5 h-3.5" />
            {testing ? '测试中…' : '测连通'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 min-h-[44px] rounded-xl bg-[#18181B] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-zinc-800"
          >
            <Check className="w-4 h-4" />
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
}
