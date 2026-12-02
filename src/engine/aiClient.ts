import type {
  AiConfig,
  AnalysisReport,
  CardInput,
  ClauseFinding,
  SceneId,
} from '../types';
import { runLocalAnalysis } from './analyzer';

const AI_CONFIG_STORAGE_KEY = 'banka_ai_config_v1';

export type AiCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; errorCode: string; errorMessage: string };

export function getEffectiveAiConfig(): AiConfig {
  const envBase = (import.meta.env.VITE_AI_BASE_URL as string | undefined) ?? '';
  const envKey = (import.meta.env.VITE_AI_API_KEY as string | undefined) ?? '';
  const envModel = (import.meta.env.VITE_AI_MODEL as string | undefined) ?? '';

  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiConfig>;
      return {
        baseUrl: (
          parsed.baseUrl ||
          envBase ||
          'https://dashscope.aliyuncs.com/compatible-mode/v1'
        ).trim(),
        apiKey: (
          parsed.apiKey !== undefined ? parsed.apiKey : envKey
        ).trim(),
        model: (parsed.model || envModel || 'qwen-vl-plus').trim(),
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    baseUrl: (
      envBase || 'https://dashscope.aliyuncs.com/compatible-mode/v1'
    ).trim(),
    apiKey: envKey.trim(),
    model: (envModel || 'qwen-vl-plus').trim(),
  };
}

export function saveAiConfig(config: AiConfig): void {
  try {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota/privacy-mode errors
  }
}

export function clearAiConfig(): void {
  try {
    localStorage.removeItem(AI_CONFIG_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function hasConfiguredAiKey(): boolean {
  return getEffectiveAiConfig().apiKey.length > 0;
}

function normalizeEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  return `${trimmed}/chat/completions`;
}

function parseJsonFromResponse(content: string): Record<string, unknown> | null {
  const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1] : content;
  const braceStart = candidate.indexOf('{');
  const braceEnd = candidate.lastIndexOf('}');
  if (braceStart === -1 || braceEnd === -1) return null;
  try {
    return JSON.parse(
      candidate.slice(braceStart, braceEnd + 1),
    ) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const VALID_SCENES: SceneId[] = ['hair', 'gym', 'nail', 'food', 'car', 'other'];

export async function testAiConnection(
  config: AiConfig,
): Promise<{ ok: boolean; message: string }> {
  if (!config.apiKey.trim()) {
    return { ok: false, message: '请先填写 API Key' };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(normalizeEndpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim() || 'qwen-plus',
        max_tokens: 12,
        messages: [{ role: 'user', content: 'hi' }],
      }),
    });
    if (res.ok) {
      return { ok: true, message: `连接成功（模型 ${config.model} 响应正常）` };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: '鉴权失败（401/403），请检查 API Key' };
    }
    return { ok: false, message: `接口返回 HTTP ${res.status}` };
  } catch {
    return { ok: false, message: '网络超时或浏览器跨域受限' };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 将本地图片压缩转换为 base64 data URL，避免大图请求超时
 */
export async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function mergeSemanticClauses(
  baseClauses: ClauseFinding[],
  rawExtras: unknown,
): ClauseFinding[] {
  if (!Array.isArray(rawExtras)) return baseClauses;
  const result = [...baseClauses];
  for (let i = 0; i < rawExtras.length; i++) {
    if (result.length >= 4) break;
    const item = rawExtras[i] as Record<string, unknown>;
    if (
      !item ||
      typeof item.tag !== 'string' ||
      typeof item.plainTranslation !== 'string'
    ) {
      continue;
    }
    const alreadyExists = result.some(
      (c) =>
        c.tag.includes(item.tag as string) ||
        (typeof item.excerpt === 'string' && c.excerpt.includes(item.excerpt)),
    );
    if (!alreadyExists) {
      result.push({
        id: `ai-semantic-${i}`,
        severity: item.severity === 'red' ? 'red' : 'yellow',
        tag: item.tag,
        excerpt:
          typeof item.excerpt === 'string' && item.excerpt.trim()
            ? item.excerpt
            : '“语义识别隐晦限制条款”',
        plainTranslation: item.plainTranslation,
      });
    }
  }
  return result.slice(0, 4);
}

/**
 * 模式 A：多模态大模型感知抽取图片要素 + 本地确定性数学引擎 100% 精算（绝不覆写精算数字）
 */
export async function analyzeImageWithAi(
  imageDataUrl: string,
  userNote: string,
): Promise<AiCallResult<{ report: AnalysisReport; extractedInput: CardInput }>> {
  const cfg = getEffectiveAiConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      errorCode: 'NO_KEY',
      errorMessage: '未配置视觉模型 API Key',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 18000);

  try {
    const systemPrompt = `你是消费防坑感知提取器。请从图片中提取充卡方案字段和小字限制条款，严格只返回一段 JSON（禁止编造数字；禁止下法律无效结论）：
{
  "title": "简短卡名",
  "scene": "hair|gym|nail|food|car|other",
  "cardType": "stored_value|time_pass",
  "singlePrice": 数字(单次原价元),
  "rechargeAmount": 数字(充值实付元),
  "bonusAmount": 数字(赠送金额元，时段卡填0),
  "memberPerVisitPrice": 数字或null,
  "monthsPerVisit": 数字(几个月去1次),
  "validityMonths": 数字或null,
  "claimedDiscount": 数字或null,
  "termsText": "完整摘录图片中的小字限制条款",
  "semanticClauses": [{"severity":"red|yellow","tag":"简短标签","excerpt":"原文","plainTranslation":"中立白话风险提示"}],
  "aiInsight": "1句结合图片细节的理性消费提示（不要重新计算折扣数字）",
  "questions": ["必问店员问题1", "问题2", "问题3"]
}`;

    const userText = userNote.trim()
      ? `请识别图片中的充值方案与小字条款。用户补充：${userNote.trim()}`
      : '请识别图片中的充值方案与小字条款，按普通消费频次估算。';

    const tAiStart = performance.now();
    const res = await fetch(normalizeEndpoint(cfg.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model || 'qwen-vl-plus',
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: userText },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          errorCode: String(res.status),
          errorMessage: 'API Key 无效或无权访问该模型（401/403）',
        };
      }
      if (res.status === 400 || res.status === 422) {
        return {
          ok: false,
          errorCode: String(res.status),
          errorMessage: `当前模型（${cfg.model}）可能不支持图片识别，请在右上角切换为 qwen-vl-plus 等视觉模型`,
        };
      }
      return {
        ok: false,
        errorCode: String(res.status),
        errorMessage: `模型服务响应异常（HTTP ${res.status}）`,
      };
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return {
        ok: false,
        errorCode: 'EMPTY_RESPONSE',
        errorMessage: '模型返回为空，请对照图片在下方快速补填 3 个数字',
      };
    }

    const json = parseJsonFromResponse(content);
    if (!json) {
      return {
        ok: false,
        errorCode: 'BAD_JSON',
        errorMessage: '模型输出格式无法解析，请在下方对照图片补填数字',
      };
    }
    const tAiEnd = performance.now();

    const sceneRaw = String(json.scene || 'other') as SceneId;
    const extractedInput: CardInput = {
      title: String(json.title || '拍照识别充值方案'),
      scene: VALID_SCENES.includes(sceneRaw) ? sceneRaw : 'other',
      cardType: json.cardType === 'time_pass' ? 'time_pass' : 'stored_value',
      singlePrice: Math.max(0.01, Number(json.singlePrice) || 98),
      rechargeAmount: Math.max(0.01, Number(json.rechargeAmount) || 500),
      bonusAmount: Math.max(0, Number(json.bonusAmount) || 0),
      memberPerVisitPrice:
        json.memberPerVisitPrice != null &&
        Number(json.memberPerVisitPrice) > 0
          ? Number(json.memberPerVisitPrice)
          : undefined,
      monthsPerVisit: Math.max(0.05, Number(json.monthsPerVisit) || 1),
      validityMonths:
        json.validityMonths != null && Number(json.validityMonths) > 0
          ? Number(json.validityMonths)
          : undefined,
      claimedDiscount:
        json.claimedDiscount != null && Number(json.claimedDiscount) > 0
          ? Number(json.claimedDiscount)
          : undefined,
      termsText: String(json.termsText || userNote || ''),
    };

    const aiInsight =
      typeof json.aiInsight === 'string' && json.aiInsight.trim()
        ? json.aiInsight.trim()
        : undefined;

    const report = runLocalAnalysis(
      extractedInput,
      'ai-hybrid',
      `视觉模型（${cfg.model}）提取要素 + 本地确定性数学引擎 100% 复核`,
      aiInsight,
    );
    if (report.trace[0]) {
      report.trace[0].detail = `VLM (${cfg.model}) 视觉提取方案与条款文本`;
      report.trace[0].ms = Math.round(tAiEnd - tAiStart);
    }

    report.clauses = mergeSemanticClauses(report.clauses, json.semanticClauses);
    if (Array.isArray(json.questions) && json.questions.length >= 3) {
      report.questions = json.questions.slice(0, 3).map((q) => String(q));
    }

    return { ok: true, data: { report, extractedInput } };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        errorMessage: '视觉识别超时（18s），请对照图片在下方快速补填 3 个数字',
      };
    }
    return {
      ok: false,
      errorCode: 'NETWORK',
      errorMessage: '网络或跨域受限无法访问模型接口，已保留图片供快速对照抄录',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 模式 B：将本地精算真账喂给可选 LLM 补充语义洞察与定制话术（严格锁死数学结论不被覆盖）
 */
export async function analyzeCustomWithOptionalAi(
  input: CardInput,
): Promise<AnalysisReport> {
  const localReport = runLocalAnalysis(input, 'local');
  const cfg = getEffectiveAiConfig();
  if (!cfg.apiKey) {
    return localReport;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);

  try {
    const tAiStart = performance.now();
    const prompt = `基于以下本地精算确认的事实数据，提供语义补充（严禁修改折扣/回本等数字，严禁下法律无效结论）：
方案：${input.title}，单次原价 ¥${input.singlePrice}，充值 ¥${input.rechargeAmount}，赠送 ¥${input.bonusAmount}，真实等效 ${localReport.math.effectiveDiscount} 折，${localReport.math.breakEvenVisits} 次（${localReport.math.breakEvenMonths} 个月）回本，余数 ¥${localReport.math.remainderAmount}。
条款文本：${input.termsText || '无'}
请只返回 JSON：{"aiInsight":"1句深度防坑提醒","semanticClauses":[{"severity":"yellow","tag":"隐晦限制","excerpt":"原文","plainTranslation":"白话风险提示"}],"questions":["追问1","追问2","追问3"],"refusals":{"polite":"礼貌微笑版","excuse":"借口脱身版","humor":"幽默化解版"}}`;

    const res = await fetch(normalizeEndpoint(cfg.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model || 'qwen-plus',
        temperature: 0.35,
        messages: [
          {
            role: 'system',
            content: '你是冷静中立的消费防坑顾问，输出纯 JSON，不修改输入数字。',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) return localReport;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return localReport;
    const json = parseJsonFromResponse(content);
    if (!json) return localReport;
    const tAiEnd = performance.now();

    const merged: AnalysisReport = {
      ...localReport,
      engineSource: 'ai-hybrid',
      aiNote: `神经符号双核：本地确定性精算 + 模型（${cfg.model}）语义补充`,
      trace: localReport.trace.map((step, idx) =>
        idx === 3
          ? {
              ...step,
              detail: `LLM (${cfg.model}) 语义补充与话术定制`,
              ms: Math.round(tAiEnd - tAiStart),
            }
          : step,
      ),
    };
    if (typeof json.aiInsight === 'string' && json.aiInsight.trim()) {
      merged.aiInsight = json.aiInsight.trim();
    }
    merged.clauses = mergeSemanticClauses(merged.clauses, json.semanticClauses);
    if (Array.isArray(json.questions) && json.questions.length >= 3) {
      merged.questions = json.questions.slice(0, 3).map((q) => String(q));
    }
    const r = json.refusals as Record<string, unknown> | undefined;
    if (
      r &&
      typeof r.polite === 'string' &&
      typeof r.excuse === 'string' &&
      typeof r.humor === 'string'
    ) {
      merged.refusals = {
        polite: r.polite,
        excuse: r.excuse,
        humor: r.humor,
      };
    }
    return merged;
  } catch {
    return localReport;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 已配 Key 时，用大模型深度拆解复杂口述（如“充2000送500和3次肩颈，赠金半年过期”）
 */
export async function parseUtteranceWithOptionalAi(
  text: string,
): Promise<Partial<CardInput> | null> {
  const cfg = getEffectiveAiConfig();
  if (!cfg.apiKey || !text.trim()) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(normalizeEndpoint(cfg.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model || 'qwen-plus',
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              '你是结构化槽位提取器。从口述消费方案提取 JSON：{"scene":"hair|gym|nail|food|car|other","cardType":"stored_value|time_pass","singlePrice":number,"rechargeAmount":number,"bonusAmount":number,"memberPerVisitPrice":number|null,"monthsPerVisit":number,"validityMonths":number|null,"claimedDiscount":number|null,"termsText":"条款片段"}。只输出 JSON。',
          },
          { role: 'user', content: text.trim() },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const json = parseJsonFromResponse(
      data.choices?.[0]?.message?.content ?? '',
    );
    if (!json) return null;
    const sceneRaw = String(json.scene || 'other') as SceneId;
    const scene = VALID_SCENES.includes(sceneRaw) ? sceneRaw : 'other';
    const rechargeAmount =
      Number(json.rechargeAmount) > 0 ? Number(json.rechargeAmount) : undefined;
    const bonusAmount =
      Number(json.bonusAmount) >= 0 ? Number(json.bonusAmount) : 0;
    return {
      scene,
      cardType: json.cardType === 'time_pass' ? 'time_pass' : 'stored_value',
      ...(Number(json.singlePrice) > 0
        ? { singlePrice: Number(json.singlePrice) }
        : {}),
      ...(rechargeAmount !== undefined ? { rechargeAmount } : {}),
      bonusAmount,
      memberPerVisitPrice:
        Number(json.memberPerVisitPrice) > 0
          ? Number(json.memberPerVisitPrice)
          : undefined,
      ...(Number(json.monthsPerVisit) > 0
        ? { monthsPerVisit: Number(json.monthsPerVisit) }
        : {}),
      validityMonths:
        Number(json.validityMonths) > 0
          ? Number(json.validityMonths)
          : undefined,
      claimedDiscount:
        Number(json.claimedDiscount) > 0 && Number(json.claimedDiscount) < 10
          ? Number(json.claimedDiscount)
          : undefined,
      termsText: typeof json.termsText === 'string' ? json.termsText : text,
      ...(rechargeAmount
        ? {
            title:
              bonusAmount > 0
                ? `AI 解析充 ${rechargeAmount} 送 ${bonusAmount} 方案`
                : `AI 解析 ¥${rechargeAmount} 方案`,
          }
        : {}),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
