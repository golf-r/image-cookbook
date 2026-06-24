# GitHub 发布设计：冲 1k+ Star 的定位与发射方案

**日期：** 2026-06-24
**作者：** brainstorming session
**状态：** 已确认，进入实施计划

---

## 1. 战略定位

**英文 tagline（README 顶部）：**

> **gpt-image-1 / 2 cookbook — 50 production-grade prompts + a Svelte 5 reference UI for the OpenAI image API.**

**中文 tagline（zh-CN README）：**

> **OpenAI 图像 API 的实战 Cookbook —— 50 条结构化人像 prompt + 一个开箱即用的 PWA 参考前端。**

**定位逻辑：**

- **不** 跟 ComfyUI / AUTOMATIC1111 / Open WebUI 拼"自托管 WebUI"装机量——这条赛道已被 60k–140k★ 项目封死
- **不** 假装自己是 SaaS 产品
- **占住"想用 OpenAI gpt-image API 做生产级活儿的人来这里抄作业"这个 niche**——目前 GitHub 上无领头项目
- **护城河 = 50 条结构化人像 prompt**：这是 OpenAI 图像 API 圈子里别人没有的、可被截图传播的稀缺资产

---

## 2. Hero Asset（README 顶部"五秒 hook"）

**方案 A：人像作品矩阵（已确认）**

```
+-----------------------------------------------+
|   [👩][👩][👨]      Reproducible photo-       |
|   [👨][👩][👩]      realistic portraits via   |
|   [👩][👨][👩]      OpenAI Image API.         |
|                                               |
|                       50 prompts. Live demo.  |
|                       [→ Try it]              |
|                                               |
|   ```json                                     |
|   { "identity_lock": {                        |
|     "input_fidelity": "high", ...             |
|   ```                                         |
+-----------------------------------------------+
```

**核心元素：**

- 8 张精选人像拼成 3×3 矩阵（中心位放 prompt JSON 片段）
- 主标语 + 50 prompts. Live demo. + Try it CTA
- 矩阵下方接 30s autoplay GIF（CLI 跑批量 → 实时进度 → 出图）

---

## 3. README 重构方案

### 3.1 整体结构（英文版）

```text
[Hero: 3×3 portrait matrix + tagline + CTA]
[30s autoplay GIF: CLI 批量出图]

────────────────────────────────────────

## Why this exists                      ← 3 句话，不超过 60 词
## Quickstart (60 seconds)              ← pip install → export key → 一行命令
## Live demo                            ← BYO key, no signup
## The 50-prompt cookbook               ← 表格：编号 / 缩略图 / scene / lighting / prompt 摘要
## The method (anatomy of a prompt)     ← 分层图：identity_lock → micro_details → scene_pack → lighting → negatives
## Architecture                         ← 1 段 + 1 图：FastAPI + WebSocket + Svelte 5 + CLI 共享内核
## Testing / Roadmap / Contributing / License
```

### 3.2 与现有 README 的对比

| 现 README | 新 README | 原因 |
|---|---|---|
| 中文为主，英文"计划中" | **英文为主**，`README.zh-CN.md` 副本互链 | GitHub 70% 流量来自非中文开发者 |
| 顶部 11 个 badge | **3 个 badge**（License / Demo / Stars） | badge 太多显得业余 |
| "✨ 核心特性" 4 个并列卖点 | **删，合并到 Why this exists 3 句话** | 一个卖点比四个强 |
| "📊 与同类项目对比" 表 | **删掉**，改为 What this is NOT 三行 | 跟 ComfyUI 比是自降身价，错误锚定 |
| "🏆 Showcase" 空着 | **改成 50-prompt cookbook 表格**；showcase 移到 Discussions | 不要展示真空 |
| "🛠 提示词工程" 在末尾 | **改名 The method，提到中段，配分层图** | 这是核心方法论 |
| LICENSE 未声明 | **明确 MIT**（已有 LICENSE 文件，README 顶部 badge 强化） | 0 摩擦 |

### 3.3 中文 README

- 现有中文 README 改名 `README.zh-CN.md`，保留所有内容
- 英文版与中文版顶部互链（`[English] [中文]`）
- 中文版的细节方法论可以保留更多，作为深度读者的延伸

---

## 4. Live Demo 部署方案（Vercel BYO-key）

### 4.1 架构

```
┌──────────────────────────────────────────┐
│  Vercel CDN: frontend/dist/* (PWA)       │
│  └─→ localStorage 存 OPENAI_API_KEY       │
└──────────────────────────────────────────┘
                 │ POST /api/generate
                 ▼
┌──────────────────────────────────────────┐
│  Vercel Serverless: api.py 改造入口        │
│  ├─→ IP rate limit (Upstash 免费档)       │
│  ├─→ 透传 user key → OpenAI               │
│  └─→ 服务端不存任何 key                    │
└──────────────────────────────────────────┘
```

### 4.2 工程清单

- 写 `vercel.json` + 改造 `api.py` 入口适配 Serverless Function
- 加 IP-based 限流（Upstash Redis 免费档：10 req/IP/hour）
- 写 demo 落地页"BYO key"横幅 + "怎么拿 OpenAI key"链接

### 4.3 风险与降级

- **风险：** Vercel hobby plan 100GB/月 带宽，HN front page 24 小时可能撑不过
- **降级：** rate limit 触发后自动切到"看示例画廊 + 必须自己 clone 跑"模式
- **预算：** 全部跑在免费档（Vercel hobby + Upstash free），$0/月

---

## 5. 营销动作清单（已确认）

### 5.1 P0 必做

| # | 动作 | 工时 |
|---|---|---|
| 1 | 英文 README 为默认，中文移到 `README.zh-CN.md` | 4–6h |
| 2 | 部署 Vercel/Cloudflare live demo（BYO key） | 3–4h |
| 3 | Show HN + r/MachineLearning + r/StableDiffusion + r/OpenAI 各一帖 | 2h（文案）+ 1h（发布） |

### 5.2 P1 加分

| # | 动作 | 工时 |
|---|---|---|
| 4 | 30–60 秒 README hero GIF（CLI 跑批量 / 实时进度 / 出图） | 1h |
| 5 | Twitter/X 主题 thread（8–12 条 + 出图对比配图） | 3h |

### 5.3 P2 不做（本期）

- ❌ awesome-* 列表 PR：长水多，留到 D+7 达到 50+ star 后再发
- ❌ 方法论架构图作为 hero（已用作品矩阵替代）

---

## 6. 实施时序（5 个工作日）

| Day | 工作 | 工时 |
|---|---|---|
| **Day 1** | 重写英文 README（含 hero matrix 占位） | 6h |
| | 现中文 README 改名 `README.zh-CN.md`，双语互链 | 0.5h |
| | 拍 30s 终端 GIF | 1h |
| **Day 2** | 选 8 张精选人像 → 拼 3×3 matrix（Figma / Excalidraw） | 2h |
| | 画 method 分层图（Excalidraw） | 1h |
| | Vercel demo 部署 + BYO-key + Upstash 限流 | 4h |
| **Day 3** | 50-prompt cookbook 表格自动生成（从 v2.json 出表 + 缩略图） | 3h |
| | Architecture 段落（1 段 + 1 图） | 1h |
| **Day 4** | Twitter thread 草稿（12 条 + 8 张配图） | 3h |
| | Show HN 文案 + Reddit 三贴文案（每个侧重不同） | 2h |
| **Day 5 (周二/三 11AM EST)** | **同步发射**：HN + Reddit + Twitter 三路推 | 1h |
| | 第一波回应（HN 评论 30 分钟内必回） | 持续 6h |
| **D+7** | 评估 star 数；≥100 则给 awesome-* 提 PR | 1h |

**总工时：约 24 小时（约 3 个全天）**

---

## 7. 预期产出（坦诚版）

| 情境 | 概率 | Star 区间 |
|---|---|---|
| 上 HN front page top 10 + Twitter 命中 KOL | 10% | 3k–8k |
| 上 HN front page 但只挂 6h | 25% | 800–2k |
| HN 没上但 r/StableDiffusion 火了 | 30% | 400–1k |
| 哪里都没火，靠 awesome-* 长尾 | 30% | 80–300 |
| 完全无人问津 | 5% | <50 |

**期望值 E[star] ≈ 1.1k**

完整执行此清单后，达成 1k+ Star 是大概率事件（约 60% 累计概率）。

---

## 8. 决策记录（Why this design）

### 8.1 为什么选路线 A（OpenAI cookbook）而不是其他

- 路线 B（"方法论权威教程"）：纯英文文档项目天花板更高（3–10k★），但要求作者本人在 prompt 工程圈有声望背书，否则"自封权威"反弹大
- 路线 C（自托管 SaaS）：需要做完整 Docker 化、队列、多租户认证——工程量 10x，且与 Replicate / Together 直接竞争

**A 是 资产匹配 × 赛道空白 × 工程量 的最优解。**

### 8.2 为什么删 "与同类项目对比" 表

放跟 ComfyUI / InvokeAI 这种 60k★+ 的对比表，相当于把自己锚定到那个尺度——读者会问"那我为啥不直接用 ComfyUI"。新版用 "What this is NOT"（"不是 SD WebUI / 不是 ComfyUI 替代 / 不是无审查方案"）反向收敛预期。

### 8.3 为什么 hero 选作品矩阵而不是方法论图

GitHub 用户 5 秒决定 star 不 star。作品矩阵是视觉冲击力最强的——一眼看到 8 张高质量 AI 人像 + "50 prompts" 文字，立刻有"我要这个"的欲望。方法论图理性、但慢热，作为第二屏内容更合适。

### 8.4 为什么不做 awesome-* PR

awesome 列表的维护者收 PR 时会去看 repo star 数。0 star 的项目几乎必被拒。这是一个先有鸡还是先有蛋的问题——先靠 HN / Reddit / Twitter 把 star 推到 50+，再 D+7 走 awesome-* 路径。

---

## 9. 下一步

调用 `writing-plans` skill 把本设计文档拆分为可执行任务清单（按 Day 1–5 时序 + P0/P1 分级 + 验收标准），保存到 `docs/plans/2026-06-24-github-launch-plan.md`。
