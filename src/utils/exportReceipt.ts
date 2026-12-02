import { formatFrequencyLabel } from '../engine/math';
import type { AnalysisReport, CardInput, CardType, SceneId } from '../types';

const VALID_SCENES: SceneId[] = ['hair', 'gym', 'nail', 'food', 'car', 'other'];

const SCENE_ALIASES: Record<string, SceneId> = {
  hair: 'hair',
  理发: 'hair',
  美发: 'hair',
  gym: 'gym',
  健身: 'gym',
  nail: 'nail',
  美甲: 'nail',
  美容: 'nail',
  food: 'food',
  餐饮: 'food',
  奶茶: 'food',
  car: 'car',
  洗车: 'car',
  other: 'other',
  其他: 'other',
};

export function parseDeepLinkParams(search: string, hash = ''): CardInput | null {
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?')) : '';
  const queryStr = search && search.length > 1 ? search : hashQuery;
  if (!queryStr || queryStr.length < 2) return null;
  const params = new URLSearchParams(queryStr);
  const single = Number(params.get('single'));
  const recharge = Number(params.get('recharge'));
  if (
    !Number.isFinite(single) ||
    single <= 0 ||
    !Number.isFinite(recharge) ||
    recharge <= 0
  ) {
    return null;
  }

  const sceneRaw = (params.get('scene') ?? '').trim();
  const scene: SceneId =
    SCENE_ALIASES[sceneRaw] ??
    (VALID_SCENES.includes(sceneRaw as SceneId)
      ? (sceneRaw as SceneId)
      : 'other');
  const cardType: CardType =
    params.get('type') === 'time_pass' ? 'time_pass' : 'stored_value';
  const bonusRaw = Number(params.get('bonus'));
  const bonus =
    Number.isFinite(bonusRaw) && bonusRaw >= 0 ? Math.min(bonusRaw, 1000000) : 0;
  const freqRaw = Number(params.get('freq'));
  const freq =
    Number.isFinite(freqRaw) && freqRaw >= 0.05 && freqRaw <= 120
      ? freqRaw
      : 1;
  const validityRaw = Number(params.get('validity'));
  const memberRaw = Number(params.get('member'));
  const claimedRaw = Number(params.get('claimed'));
  const terms = (params.get('terms') ?? '').slice(0, 400);
  const title = (params.get('title') ?? '阿宝直达测算方案').slice(0, 60);

  return {
    title,
    scene,
    cardType,
    singlePrice: Math.min(single, 1000000),
    rechargeAmount: Math.min(recharge, 1000000),
    bonusAmount: cardType === 'time_pass' ? 0 : bonus,
    monthsPerVisit: freq,
    validityMonths:
      Number.isFinite(validityRaw) && validityRaw > 0 && validityRaw <= 120
        ? validityRaw
        : undefined,
    memberPerVisitPrice:
      Number.isFinite(memberRaw) && memberRaw > 0 && memberRaw <= 1000000
        ? memberRaw
        : undefined,
    claimedDiscount:
      Number.isFinite(claimedRaw) && claimedRaw > 0 && claimedRaw < 10
        ? claimedRaw
        : undefined,
    termsText: terms,
  };
}

export function buildDeepLinkUrl(input: CardInput): string {
  const url = new URL(window.location.href);
  url.search = '';
  const params = new URLSearchParams();
  params.set('scene', input.scene);
  params.set('type', input.cardType);
  params.set('single', String(input.singlePrice));
  params.set('recharge', String(input.rechargeAmount));
  if (input.bonusAmount > 0) params.set('bonus', String(input.bonusAmount));
  params.set('freq', String(input.monthsPerVisit));
  if (input.validityMonths) params.set('validity', String(input.validityMonths));
  if (input.memberPerVisitPrice) {
    params.set('member', String(input.memberPerVisitPrice));
  }
  if (input.claimedDiscount) {
    params.set('claimed', String(input.claimedDiscount));
  }
  if (input.termsText.trim()) params.set('terms', input.termsText.trim());
  if (input.title.trim()) params.set('title', input.title.trim());
  url.search = params.toString();
  return url.toString();
}

export function formatShareSummaryText(report: AnalysisReport): string {
  const dot =
    report.verdict === 'red' ? '🔴' : report.verdict === 'yellow' ? '🟡' : '🟢';
  const remainderLine =
    report.input.cardType === 'stored_value' && report.math.remainderAmount > 0
      ? `第 ${report.math.fullVisits} 次后剩 ¥${report.math.remainderAmount} 尾数（清卡需补 ¥${report.math.topUpNeeded}）`
      : `实付 ¥${report.input.rechargeAmount}，回本需 ${report.math.breakEvenVisits} 次`;
  const topTags = report.clauses
    .slice(0, 2)
    .map((c) => c.tag)
    .join(' / ');

  return [
    `【阿宝收银台体检单】${dot} ${report.verdictBadge}`,
    `方案：${report.input.title}（实付 ¥${report.input.rechargeAmount}，单次原价 ¥${report.input.singlePrice}）`,
    `真账：实算 ${report.math.effectiveDiscount} 折 · 约 ${report.math.breakEvenMonths} 个月回本 · ${remainderLine}`,
    `风险点：${topTags || '暂无明显限制条款'}（仅供辅助决策参考）`,
  ].join('\n');
}

const NO_LINE_START_PUNCT = new Set([
  '，',
  '。',
  '、',
  '；',
  '：',
  '！',
  '？',
  '）',
  '】',
  '》',
  '”',
  '’',
  ',',
  '.',
  ';',
  ':',
  '!',
  '?',
  ')',
]);

/**
 * 支持换行符与中文避头点（标点不落下一行行首）
 */
function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) continue;
    const chars = Array.from(para);
    let current = '';
    for (const ch of chars) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        if (NO_LINE_START_PUNCT.has(ch) && current.length > 1) {
          // 标点避头：把当前行尾字连同标点一起放到下一行，避免孤立标点打头
          const prevChars = Array.from(current);
          const lastChar = prevChars.pop()!;
          lines.push(prevChars.join(''));
          current = lastChar + ch;
        } else {
          lines.push(current);
          current = ch;
        }
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

/**
 * 纯前端 Canvas 2D 生成高清撕纸体检单 PNG 长图（测量与绘制共用同一套精确几何坐标）
 */
export async function exportReceiptPng(
  report: AnalysisReport,
): Promise<'shared' | 'downloaded'> {
  const width = 750;
  const padX = 48;
  const contentW = width - padX * 2;
  const fontStack =
    '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  const mcanvas = document.createElement('canvas');
  mcanvas.width = width;
  mcanvas.height = 100;
  const mctx = mcanvas.getContext('2d')!;

  mctx.font = `900 30px ${fontStack}`;
  const rawTitleLines = wrapLines(mctx, report.input.title, contentW - 220);
  const titleLines =
    rawTitleLines.length > 2
      ? [
          rawTitleLines[0],
          `${rawTitleLines[1].slice(0, Math.max(1, rawTitleLines[1].length - 1))}…`,
        ]
      : rawTitleLines;

  mctx.font = `500 23px ${fontStack}`;
  const summaryLines = wrapLines(mctx, report.verdictSummary, contentW - 36);

  const barText =
    report.input.cardType === 'time_pass'
      ? `假设出勤跌至 25%（${report.math.timePassDecayedVisits} 次）时，单次升至 ¥${Math.round(report.math.timePassDecayedUnitCost ?? 0)}`
      : report.math.insufficientForOneVisit
        ? `账面总额 ¥${report.math.totalFaceValue} 不足单次扣费 ¥${report.math.deductPerVisit}`
        : report.math.remainderAmount > 0
          ? `连去 ${report.math.fullVisits} 次后必剩 ¥${report.math.remainderAmount} 尾数（清卡需补 ¥${report.math.topUpNeeded}）`
          : `每次扣 ¥${report.math.deductPerVisit}，正好 ${report.math.fullVisits} 次清零无尾数`;

  mctx.font = `700 21px ${fontStack}`;
  const barLines = wrapLines(mctx, barText, contentW - 36);
  const barBoxH = 26 + barLines.length * 30;

  const clausesToDraw = report.clauses.slice(0, 4);
  const clauseBlocks = clausesToDraw.map((c) => {
    mctx.font = `400 20px ${fontStack}`;
    return {
      clause: c,
      lines: wrapLines(mctx, `白话：${c.plainTranslation}`, contentW - 32),
    };
  });

  // 精确坐标排版累加
  let cursorY = 72; // 顶部流水头 baseline
  cursorY += 42; // 标题起点
  const titleY = cursorY;
  cursorY += Math.max(1, titleLines.length) * 38 + 6;
  const premiseY = cursorY;
  cursorY += 34;

  const summaryY = cursorY;
  const summaryBoxH = summaryLines.length * 33 + 28;
  cursorY += summaryBoxH + 22;

  const gridY = cursorY;
  const gridH = 128;
  cursorY += gridH + 16;

  const barY = cursorY;
  cursorY += barBoxH + 36;

  const clauseHeaderY = cursorY;
  cursorY += 28;

  const clauseItems = clauseBlocks.map((b) => {
    const boxH = 50 + b.lines.length * 29;
    const item = { ...b, y: cursorY, boxH };
    cursorY += boxH + 12;
    return item;
  });

  cursorY += 12;
  const dividerY = cursorY;
  cursorY += 32;
  const brandY = cursorY;
  cursorY += 28;
  const disclaimerY = cursorY;
  const totalHeight = cursorY + 56;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, width, totalHeight);

  const cardTop = 24;
  const cardBottom = totalHeight - 24;
  const cardLeft = 24;
  const cardRight = width - 24;
  const toothW = 20;
  const toothH = 11;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(cardLeft, cardTop + toothH);
  for (let x = cardLeft; x < cardRight; x += toothW) {
    const nextX = Math.min(cardRight, x + toothW);
    const midX = (x + nextX) / 2;
    ctx.lineTo(midX, cardTop);
    ctx.lineTo(nextX, cardTop + toothH);
  }
  ctx.lineTo(cardRight, cardBottom - toothH);
  for (let x = cardRight; x > cardLeft; x -= toothW) {
    const prevX = Math.max(cardLeft, x - toothW);
    const midX = (x + prevX) / 2;
    ctx.lineTo(midX, cardBottom);
    ctx.lineTo(prevX, cardBottom - toothH);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // 1. 顶部流水头
  ctx.fillStyle = '#71717A';
  ctx.font = '700 19px monospace';
  ctx.fillText('适配阿宝生态 · 第三方消费防坑辅助体检单', padX, 72);

  // 2. 标题、前提说明与印章
  ctx.fillStyle = '#18181B';
  ctx.font = `900 30px ${fontStack}`;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, padX, titleY + idx * 38);
  });

  const premiseText = `实付 ¥${report.input.rechargeAmount}${
    report.input.bonusAmount > 0 ? `+赠¥${report.input.bonusAmount}` : ''
  } · 原价 ¥${report.input.singlePrice} · ${formatFrequencyLabel(
    report.input.monthsPerVisit,
  )}`;
  ctx.fillStyle = '#52525B';
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText(premiseText, padX, premiseY, contentW - 210);

  const verdictColor =
    report.verdict === 'red'
      ? '#DC2626'
      : report.verdict === 'yellow'
        ? '#D97706'
        : '#059669';
  const verdictBg =
    report.verdict === 'red'
      ? '#FEF2F2'
      : report.verdict === 'yellow'
        ? '#FFFBEB'
        : '#ECFDF5';

  ctx.save();
  ctx.translate(width - padX - 98, titleY - 6);
  ctx.rotate(-0.045);
  ctx.fillStyle = verdictBg;
  ctx.strokeStyle = verdictColor;
  ctx.lineWidth = 3.5;
  ctx.fillRect(-100, -26, 200, 52);
  ctx.strokeRect(-100, -26, 200, 52);
  ctx.fillStyle = verdictColor;
  ctx.font = `900 23px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.fillText(report.verdictBadge, 0, 8);
  ctx.restore();

  // 3. 摘要框
  ctx.fillStyle = verdictBg;
  ctx.fillRect(padX, summaryY, contentW, summaryBoxH);
  ctx.strokeStyle = verdictColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX, summaryY, contentW, summaryBoxH);
  ctx.fillStyle = '#18181B';
  ctx.font = `500 23px ${fontStack}`;
  summaryLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 18, summaryY + 34 + idx * 33);
  });

  // 4. 数学真账双列卡片（带 maxWidth 保护不溢出）
  const colW = (contentW - 20) / 2;
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(padX, gridY, colW, gridH);
  ctx.fillRect(padX + colW + 20, gridY, colW, gridH);

  ctx.fillStyle = '#52525B';
  ctx.font = `700 19px ${fontStack}`;
  ctx.fillText('真实等效折扣', padX + 18, gridY + 32);
  ctx.fillText('回本门槛', padX + colW + 38, gridY + 32);

  const discountStr = `${report.math.effectiveDiscount} 折`;
  const paybackStr = `${report.math.breakEvenVisits} 次 / ${report.math.breakEvenMonths} 月`;
  ctx.fillStyle =
    report.math.effectiveDiscount > 10 || report.verdict === 'red'
      ? '#DC2626'
      : '#18181B';
  ctx.font = `900 ${discountStr.length > 9 ? 26 : 36}px ${fontStack}`;
  ctx.fillText(discountStr, padX + 18, gridY + 76, colW - 36);

  ctx.fillStyle = '#18181B';
  ctx.font = `900 ${paybackStr.length > 12 ? 22 : paybackStr.length > 9 ? 28 : 36}px ${fontStack}`;
  ctx.fillText(paybackStr, padX + colW + 38, gridY + 76, colW - 36);

  // 宫格底部反差/前提小字注
  ctx.font = `600 16px ${fontStack}`;
  if (
    report.input.cardType === 'stored_value' &&
    report.math.claimedDiscount &&
    report.math.effectiveDiscount > report.math.claimedDiscount + 0.2
  ) {
    ctx.fillStyle = '#DC2626';
    ctx.fillText(
      `口头 ${report.math.claimedDiscount}折 · 差 +${(
        report.math.effectiveDiscount - report.math.claimedDiscount
      ).toFixed(2)}折`,
      padX + 18,
      gridY + 108,
      colW - 36,
    );
  } else if (
    report.input.cardType === 'time_pass' &&
    report.math.timePassScenarios
  ) {
    ctx.fillStyle = '#DC2626';
    ctx.fillText(
      `25%出勤 ¥${Math.round(report.math.timePassScenarios.quarter.unitCost)}/次`,
      padX + 18,
      gridY + 108,
      colW - 36,
    );
  }
  ctx.fillStyle = '#71717A';
  ctx.fillText(
    `按${formatFrequencyLabel(report.input.monthsPerVisit)}测算`,
    padX + colW + 38,
    gridY + 108,
    colW - 36,
  );

  // 5. 尾数/情景提示横条（支持自动换行不溢出）
  ctx.fillStyle = '#18181B';
  ctx.fillRect(padX, barY, contentW, barBoxH);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 21px ${fontStack}`;
  barLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 18, barY + 32 + idx * 30);
  });

  // 6. 小字照妖镜
  ctx.fillStyle = '#18181B';
  ctx.font = `900 23px ${fontStack}`;
  ctx.fillText('小字照妖镜 · 重点提示', padX, clauseHeaderY);

  for (const item of clauseItems) {
    const isRed = item.clause.severity === 'red';
    ctx.fillStyle = isRed ? '#FEF2F2' : '#FFFBEB';
    ctx.fillRect(padX, item.y, contentW, item.boxH);
    ctx.fillStyle = isRed ? '#DC2626' : '#D97706';
    ctx.font = `900 20px ${fontStack}`;
    ctx.fillText(
      `${isRed ? '● 高风险' : '● 注意'} · ${item.clause.tag}`,
      padX + 16,
      item.y + 30,
      contentW - 32,
    );
    ctx.fillStyle = '#27272A';
    ctx.font = `400 20px ${fontStack}`;
    item.lines.forEach((line, idx) => {
      ctx.fillText(line, padX + 16, item.y + 62 + idx * 29);
    });
  }

  // 7. 底部矢量盾徽与合规声明
  ctx.strokeStyle = '#E4E4E7';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(padX, dividerY);
  ctx.lineTo(width - padX, dividerY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 绘制纯矢量小盾牌图标
  ctx.save();
  ctx.fillStyle = '#059669';
  ctx.beginPath();
  ctx.moveTo(padX + 10, brandY - 16);
  ctx.lineTo(padX + 20, brandY - 12);
  ctx.lineTo(padX + 20, brandY - 3);
  ctx.quadraticCurveTo(padX + 10, brandY + 4, padX + 10, brandY + 4);
  ctx.quadraticCurveTo(padX, brandY + 4, padX, brandY - 3);
  ctx.lineTo(padX, brandY - 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#18181B';
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText('办卡冷静器 · 阿宝收银台消费防坑辅助工具', padX + 28, brandY);

  ctx.fillStyle = '#71717A';
  ctx.font = `400 17px ${fontStack}`;
  ctx.fillText(
    '声明：仅基于公开数学测算与消费条款常识提供辅助参考，不构成法律或金融建议。',
    padX,
    disclaimerY,
    contentW,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('导出图片失败'))),
      'image/png',
    );
  });

  const fileName = `办卡冷静体检单-${Date.now()}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `办卡冷静体检单：${report.input.title}`,
        text: formatShareSummaryText(report),
        files: [file],
      });
      return 'shared';
    } catch {
      // 用户取消系统分享时降级为本地下载
    }
  }

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

function toIcsDate(date: Date): string {
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const y = safe.getUTCFullYear();
  const m = String(safe.getUTCMonth() + 1).padStart(2, '0');
  const d = String(safe.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * 纯前端生成 .ics 日历提醒文件（对偏移天数设 100 年上限，防止极端金额溢出 Invalid Date）
 */
export function downloadValidityIcs(report: AnalysisReport): void {
  const now = new Date();
  const breakEvenDays = Math.min(
    36500,
    Math.max(1, Math.round(report.math.breakEvenMonths * 30)),
  );
  const breakEvenDate = new Date(now.getTime() + breakEvenDays * 86400000);
  const validityMonths = Math.min(120, report.math.validityMonths ?? 12);
  const expiryWarnDays = Math.min(
    36500,
    Math.max(7, validityMonths * 30 - 30),
  );
  const expiryWarnDate = new Date(now.getTime() + expiryWarnDays * 86400000);

  const safeTitle = report.input.title.replace(/[\r\n]+/g, ' ').trim();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BankaLengjingqi//AlipayAbao//CN',
    'BEGIN:VEVENT',
    `UID:breakeven-${report.id}@banka-lengjingqi`,
    `DTSTAMP:${toIcsDate(now)}T090000Z`,
    `DTSTART;VALUE=DATE:${toIcsDate(breakEvenDate)}`,
    `SUMMARY:【办卡冷静器】核对「${safeTitle}」是否已回本`,
    `DESCRIPTION:预计此时已累计消费 ${report.math.breakEvenVisits} 次（本金 ¥${report.input.rechargeAmount}），请检查门店履约与剩余额度。`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `UID:expiry-${report.id}@banka-lengjingqi`,
    `DTSTAMP:${toIcsDate(now)}T090000Z`,
    `DTSTART;VALUE=DATE:${toIcsDate(expiryWarnDate)}`,
    `SUMMARY:【防过期提醒】「${safeTitle}」即将到期，请及时清空余额`,
    `DESCRIPTION:距离预设 ${validityMonths} 个月有效期约剩 30 天，注意核销卡内余款。`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `办卡防过期提醒-${report.input.scene}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1500);
}
