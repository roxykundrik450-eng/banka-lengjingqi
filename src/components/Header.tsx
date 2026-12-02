import { Settings, ShieldCheck } from 'lucide-react';

interface HeaderProps {
  hasCustomKey: boolean;
  onOpenSettings: () => void;
}

export function Header({ hasCustomKey, onOpenSettings }: HeaderProps) {
  return (
    <header className="flex items-center justify-between gap-2 pt-3 pb-2.5 px-4 border-b border-zinc-200/80 bg-[#FAF8F4]">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-[20px] leading-none font-black tracking-tight text-[#18181B]">
            办卡冷静器
          </h1>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-[#18181B] text-[#FAF8F4] rounded">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            阿宝收银台保镖
          </span>
        </div>
        <p className="mt-1 text-[11.5px] leading-snug text-zinc-600">
          扫码充卡前，5 秒算清真账与暗坑 · 0 登录
        </p>
      </div>

      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="模型接口设置"
        title="可选：配置 AI 识别模型接口"
        className="relative shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-lg border border-zinc-300/80 bg-white text-zinc-600 hover:text-[#18181B] hover:border-zinc-400 active:scale-95 transition"
      >
        <Settings className="w-4 h-4" />
        {hasCustomKey && (
          <span
            aria-label="已配置自定义模型"
            className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#059669] ring-2 ring-white"
          />
        )}
      </button>
    </header>
  );
}
