> [English](README.md) · **中文**

<div align="center">

# 批量图片生成工具 · Batch Image Generator

**围绕 GPT-IMAGE-2 / GPT Image 2 写实人像生成的全套工作流：结构化提示词工程、批量调用图像 API、可视化控制台、PWA、小时级定时。**

<!-- 顶部徽章带 -->
[![Status: Active](https://img.shields.io/badge/status-active-success?style=flat-square)](https://github.com/YOURNAME/imgTest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-blue.svg?style=flat-square)](https://www.python.org/)
[![Node 18+](https://img.shields.io/badge/node-18%2B-339933.svg?style=flat-square)](https://nodejs.org/)
[![Frontend: Svelte 5](https://img.shields.io/badge/frontend-Svelte%205-FF3E00.svg?style=flat-square)](https://svelte.dev)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8.svg?style=flat-square)](#pwa)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF.svg?style=flat-square)](.github/workflows/ci.yml)
[![Code style: black](https://img.shields.io/badge/code%20style-black-000000.svg?style=flat-square)](https://github.com/psf/black)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square)](CONTRIBUTING.md)
[![Stars](https://img.shields.io/github/stars/YOURNAME/imgTest?style=social)](https://github.com/YOURNAME/imgTest)

</div>

> 中文版 / [English →](docs/i18n/README.en.md)（计划中）

> 一套围绕 GPT-IMAGE-2 / GPT Image 2 写实人像生成的工作流：从结构化提示词工程、批量调用图像 API、Gradio 控制台，到 Svelte 5 PWA 前端和可定时的小时级工作流。

<div align="center">

[<img src="docs/assets/preview-desktop.png" alt="Desktop Preview" width="720"/>](docs/assets/preview-desktop.png)

*桌面端*

[<img src="docs/assets/preview-mobile.png" alt="Mobile Preview" width="220"/>](docs/assets/preview-mobile.png)

*移动端（可安装到主屏）*

</div>

---

## ✨ 核心特性

- **结构化提示词工程** —— 每条 prompt 都是 JSON 字段（id / prompt / filename / negative_prompt），从「identity_lock → subject micro-details → 场景包 → 光线物理 → 约束 → 负面项」逐层控制生成变量。
- **批量图像生成后端** —— `generate_images.py` 支持串/并行、重试、b64/URL 双模式、参考图一致性（reference mode）。
- **2 种交互方式**：
  - 命令行（CLI）：适合 CI / 定时任务
  - **Svelte 5 PWA + FastAPI 全栈**（`api.py` + `frontend/`）：现代风格面板，**WebSocket 实时进度**，**可安装到桌面 / 移动端主屏**
- **测试覆盖** —— `tests/` 包含针对提示词加载、结构化序列化、负向词合并、WebSocket 协议的单元测试。

## 🤔 为什么用这个项目？

- **可读的 prompt 工程**：不堆形容词，每条 prompt 都是 JSON 字段。改动可被 Git diff、PR review 看见。
- **不被框架绑架**：CLI 与 Svelte PWA 共用同一个 Python 后端，迁移到 ComfyUI 节点工作流也方便。
- **不丢结果**：`results.jsonl` 追加写 + 续跑支持（已存在的图片自动 skip）。
- **生产友好**：参考图一致性、限流退避、结构化日志、测试覆盖、CI 守门。
- **不绑定某家 API**：换 endpoint / model 即可；负向词、人脸一致性、并发、重试参数都暴露成可调项。

## 📊 与同类项目对比

| 特性 | 本项目 | ComfyUI | InvokeAI | Open WebUI | SD.Next |
| --- | :-: | :-: | :-: | :-: | :-: |
| 节点式工作流 | – | ✅ | ✅ | – | 部分 |
| 批量 50+ 自动出图 | ✅ | – | – | – | – |
| 写实人像 Prompt 方法论 | ✅ (16 章) | – | – | – | – |
| Web 面板 | ✅ (PWA) | ✅ | ✅ | ✅ | ✅ |
| 移动端可安装 | ✅ | – | – | ✅ | – |
| 实时进度推送 (WS) | ✅ | ✅ | ✅ | ✅ | ✅ |
| CLI / Cron 调度 | ✅ | ✅ | ✅ | – | ✅ |
| API 无关 | ✅ | – | – | – | – |
| 单文件 JS bundle gzip | <100KB | ~300KB | ~500KB | ~600KB | ~1MB |
| 单元 + E2E 测试 | ✅ | 部分 | ✅ | ✅ | 部分 |

## 🏆 Showcase

> 如果你用本项目生成了得意的作品或写了一个自定义 scene pack，欢迎在 [Discussions → Showcase](../../discussions/categories/show-and-tell) 分享——精选案例会被链接到这里。

- _等待你的第一个 PR_ 🙂

---

## 🗂 目录结构

```text
imgTest/
├── api.py                    # FastAPI 后端（与 Svelte 5 PWA 前端集成）
├── generate_images.py        # 批量图像生成核心
├── prompts.json              # 顶层 legacy prompts（场景库 + realism 框架）
├── run.ps1                   # Windows 一键启动（dev: 双进程 / -Prod: 构建+集成）
│
├── frontend/                 # Svelte 5 + Vite 5 + Tailwind 4 + PWA
│   ├── src/App.svelte        # 主 shell（创作 / 画廊 两个 tab）
│   ├── src/lib/components/   # HeaderBar / Sidebar / PromptPanel / Lightbox / …
│   ├── src/lib/stores/       # settings / prompts / task / gallery (runes-mode)
│   ├── src/lib/api/          # ofetch REST + WebSocket 客户端
│   ├── public/icons/         # PWA 图标（192/512/maskable）
│   ├── playwright.config.ts  # 浏览器烟雾测试
│   └── package.json
│
├── tests/                    # 单元测试（unittest）
│
├── docs/
│   ├── ARCHITECTURE.md       # 架构与数据流
│   ├── USAGE.md              # 详细使用指南
│   └── CHANGELOG.md          # 版本变更记录
│
├── artifacts/                # 归档的过程输出（gitignored 大文件）
│   ├── prompts/              # 各种版本的 prompt JSON
│   ├── results/              # 各种 runs 的 results.jsonl
│   └── runs/                 # 完整 run 输出（按日期/类型分类）
│
├── requirements.txt
├── LICENSE
├── CONTRIBUTING.md
└── .github/                  # Issue / PR 模板 + CI workflow
```

详细架构、数据流与模块边界见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)；端到端使用与脚本示例见 [`docs/USAGE.md`](docs/USAGE.md)。

---

## 🚀 快速开始

### 1. 安装依赖

```bash
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS / Linux

pip install -r requirements.txt
```

> Python 3.10+ 必需。Node.js 18+ 用于构建前端（可选）。

### 2. 配置 API 密钥

图像生成 API 通过环境变量读取密钥：

```bash
# Windows PowerShell
$env:IMAGE_API_KEY = "sk-..."

# macOS / Linux
export IMAGE_API_KEY="sk-..."
```

> 密钥不会写入磁盘。WebUI 与前端面板只在内存中保留。

### 3. 选一种方式启动

#### A. CLI 批量出图

```bash
python generate_images.py \
  --prompts prompts.shots.generated.gpt-img2.woman-portrait.v2.json \
  --out output/run-001 \
  --workers 3 \
  --retries 5 \
  --size 1024x1024
```

#### B. Svelte 5 PWA + FastAPI 全栈

```bash
cd frontend
npm install
npm run build      # 输出 dist/（含 PWA service worker）
cd ..
python api.py     # FastAPI 在 8030 端口，前端静态资源由 / 提供
# 浏览器打开 http://127.0.0.1:8030
```

> 首次进入会在 URL 旁出现「📲 安装」按钮（Chrome / Edge / Safari 支持）。
> API 密钥通过设置面板写入 `localStorage`（同源保护），不会随网络外发。
> 实时进度通过 `ws://<host>/ws/tasks/<task_id>` 推送，无需轮询。

或直接用 PowerShell 一键启动（推荐）：

```powershell
./run.ps1            # dev 模式：双进程并行（uvicorn + vite HMR）
./run.ps1 -Prod      # prod 模式：构建前端 + 单进程后端集成
```

---

## 🧪 测试

```bash
# 后端（Python）
python -m unittest discover tests

# 前端（TypeScript / Svelte 5）
cd frontend
npm run check       # svelte-check
npm test            # vitest（4 文件 / 7 测试）
npm run test:e2e    # Playwright（先跑 npx playwright install chromium）
```

测试覆盖：
- `test_generate_images.py` —— 提示词加载、占位符替换、结构化 prompt 序列化、负向词合并、文件安全检查、参考图一致性
- `test_api_browse.py` —— FastAPI 配置接口（prompts 列表、output presets）
- `test_api_websocket.py` —— FastAPI `/ws/tasks/{id}` 实时进度协议
- `test_resize_to_requested.py` —— 输出图尺寸校正
- `test_validate_safe_name.py` —— 路径安全校验
- `frontend/tests/stores/*.test.ts` —— settings / task / gallery 三个 runes 模式 store
- `frontend/tests/components/StatusBar.test.ts` —— 进度条 + ETA 派生
- `frontend/tests/e2e/happy-path.spec.ts` —— PWA shell、tab 切换、设置对话框、Service Worker 注册

---

## 🛠 提示词工程

> 真实感 ≈ 身份锁定 × 物理一致性 × 微细节 × 结构化约束 ÷ 冗余信息

每条 prompt 的 5 个自检问题：
1. `identity_lock` 是否有 `input_fidelity`？
2. 手部是否有动作 + 解剖兜底？
3. 场景、光线、穿搭是否来自同一个 scene pack？
4. 背景文字、logo、标签是否彻底不可读？
5. 是否删除了重复字段和重复负面词？

参考 `artifacts/prompts/prompts.shots.generated.gpt-img2.woman-portrait.v2.json` 中 50 个真实样本。

---

## 🤝 贡献

欢迎贡献代码、提示词模板、bug 报告与功能请求。

- 阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md) 了解开发流程
- Bug / 功能请求：在 GitHub Issues 提交
- 发起 PR 前请运行测试套件

本项目遵循 [`LICENSE`](LICENSE) 中的许可协议（默认 MIT）。

---

## 📚 文档索引

- 架构：[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- 使用：[`docs/USAGE.md`](docs/USAGE.md)
- 变更日志：[`docs/CHANGELOG.md`](docs/CHANGELOG.md)
