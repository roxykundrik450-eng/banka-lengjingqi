# 办卡冷静器 · 充卡防宰 & 小字照妖镜

> 支付宝「智能体涌现奖」2026（`AI 消费新体验` 赛道）参赛轻应用 MVP  
> 定位：收银台扫码付款前 10 秒随身消费防坑保镖，算清真账、照出小字限制、体面脱身。

## 核心架构：Neuro-Symbolic 神经符号双核防幻觉引擎

1. **感知与语义层（Perception）**：
   - **端侧零 Key「一句话极速拆账」**（`src/engine/nlu.ts`）：毫秒级提取场景、卡型、单次原价、充送/计次/直折金额、频次、有效期与条款片段。
   - **可选多模态视觉识别**（`src/engine/aiClient.ts`）：支持 OpenAI 兼容接口（阿里百炼 `qwen-vl-plus`、`qwen-plus`、DeepSeek 等），支持图片前端压缩上传抽取与结构化容错提示。
2. **确定性符号精算层（Symbolic Tools）**：
   - **数学真账引擎**（`src/engine/math.ts`）：严格锁死真实等效折扣、回本次数与月数、余额尾数迭代、补差清卡止损滑块、时段卡三档出勤情景推演与 Goal Seek 谈判底线反推，AI 摘要绝不覆写精算数值。
   - **19 项条款否定感知审计器**（`src/engine/clauses.ts`）：内置局部 14 字否定豁免与转折限用感知，区分“无理由可退”与“超7天概不退款”，并输出中立风险提示。
3. **对抗决策与交互闭环（Policy & Counter Agent）**：
   - 现场「必问 3 题」交互动态复判 + 「店员追击 1 秒反杀」 + 全屏大字提词浮层 + 纯前端 Canvas 2D 高清撕纸体检单 PNG 导出 + `.ics` 防过期日历提醒。

## 阿宝 Skill 卡片 URL 唤起协议

详见 [abao-skill.json](./abao-skill.json)。支持通过 URL Query 或 Hash 参数直接拉起指定方案体检单：

```text
./?scene=hair&single=98&recharge=500&bonus=188&freq=1.5&terms=不退不转有效期12个月
./?scene=gym&type=time_pass&single=120&recharge=1980&freq=0.25&validity=24
```

- `scene` 支持英文枚举（`hair`/`gym`/`nail`/`food`/`car`/`other`）及中文别名（`理发`/`健身`/`美甲`/`餐饮`/`洗车`）；`type` 支持 `stored_value`（默认储值卡）或 `time_pass`（年卡/时段卡）。

## 合规与隐私原则

- 纯静态单页应用（无后端、无登录、不上传用户个人账本），配置与对比记录仅存储于当前浏览器 `localStorage`。
- 页面底栏、体检单内部及导出长图均明示：仅基于公开数学测算与消费条款常识提供辅助参考，不构成法律或金融建议。

## 本地开发与构建

```bash
npm install
npm run dev     # 启动本地开发服务
npm run build   # TypeScript 校验并构建纯静态 dist/（base: './'）
```
