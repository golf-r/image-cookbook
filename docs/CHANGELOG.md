# 变更日志

本项目的所有重要变更都会记录在此文件。格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Changed
- 重组过程输出归档：原 `output_test/` 中散落的 prompt JSON、`results.jsonl`、run 目录统一移到 `artifacts/{prompts,results,runs/}/`。
- 升级 `.gitignore`：新增 `artifacts/runs/*/images/`、`artifacts/runs/*/responses/` 等大体积目录排除。
- 新增 `docs/ARCHITECTURE.md`、`docs/USAGE.md`、`docs/CHANGELOG.md`，以及根 `README.md`。
- **前端栈重写**：React 19 → Svelte 5 (runes) + Vite 5 + Tailwind 4 + bits-ui + lucide-svelte。React 实现已归档到 `frontend.react-archive/`，待删除。
- **CI 拆分**：`frontend-build` 现在跑 `svelte-check` + `vitest` + `vite build`，并把 `dist/` 作为 artifact 上传；新增 `frontend-e2e`（Playwright Chromium）。

### Added
- GitHub 发布所需文件：`LICENSE` (MIT)、`CONTRIBUTING.md`、`.github/ISSUE_TEMPLATE/{bug_report,feature_request}.yml`、`.github/PULL_REQUEST_TEMPLATE.md`。
- `requirements.txt` 补齐运行依赖：`fastapi`、`uvicorn`、`pydantic`、`websockets`（之前只列了 `gradio`）。
- README 徽章带状区（License / Status / Python / Node / Svelte 5 / PWA / CI / Code style / PRs / Stars）。
- `docs/assets/social-preview.png` (1280x640)、`docs/assets/logo.svg`、`docs/assets/preview-{desktop,mobile}.png` 占位截图。
- `docs/site/` + `.github/workflows/pages.yml`（GitHub Pages demo 部署）。
- `.github/release-drafter.yml` + workflow：自动起草 release notes。
- `.github/labeler.yml` + `labeler-config.yml`：按路径自动打 label。
- `CODEOWNERS`、`SUPPORT.md`、`SECURITY.md`、`.github/CODE_OF_CONDUCT.md`。
- `scripts/generate_social_preview.py` + `scripts/generate_logo.py`：可重跑的资产生成脚本。
- 后端：`api.py` 新增 `/ws/tasks/{id}` WebSocket 路由与 `_broadcast_progress` 辅助函数；`tests/test_api_websocket.py` 覆盖进度 / 日志 / done / error 协议。
- 前端：`frontend/src/lib/api/{client,gallery,tasks,ws}.ts`、`stores/{settings,task,gallery}.svelte.ts`（runes 模式 + localStorage 持久化）、13 个组件（HeaderBar / TabNav / StatusBar / PromptPanel / ConfigPanel / ReferencePanel / GenerateButton / QueueList / LogPanel / Gallery / Lightbox / SettingsDialog / ThemeToggle）。
- PWA：`vite-plugin-pwa` + Workbox 运行时缓存（`/api/gallery` NetworkFirst，`/api/images/*` CacheFirst 30 天）+ 多尺寸图标。
- Playwright：`playwright.config.ts` + `tests/e2e/happy-path.spec.ts` 烟雾测试。

## [0.3.0] - 2026-06-17

### Added
- 小时级工作流（`hourly_gpt_image_workflow.py`）：从灵感词 → scene pack → 50 条结构化 prompt → 调 `generate_images.py` 出图，输出按时间戳归档。
- 结构化 prompt 体系：每条 `shots[].prompt` 改为 JSON 对象（identity_lock / subject / pose / setting / camera / lighting / mood_and_expression / style_and_realism / colors_and_tone / technical_details / constraints / negative_prompt）。
- `generate_images.py` 支持结构化 prompt 的 JSON 序列化与多源负向词合并（top-level + per-shot + structured）。
- Scene pack 机制：KITCHEN_MORNING_WINDOWLIGHT / CAFE_WINDOW_SOFT_PORTRAIT / RAINY_STREET_UMBRELLA_CANDID / BOOKSTORE_WARM_TOPLIGHT / NIGHT_STREET_PHONE_CANDID。
- `test_hourly_gpt_image_workflow.py`：覆盖 50 shot 计数、scene-pack 抽样、负向词分类、目录冲突、子进程调用。
- `docs/superpowers/specs/2026-06-17-gpt-image-hourly-workflow-design.md` 设计 spec。

### Changed
- 顶层 `prompts.json` 调整为只保留 `style_profile / gaze_distribution / global_rules / shots`，删除冗余的 `character_profile / negative_prompt`。
- 灵感词从无约束的 5 项扩到 4 项封顶（最多 1 个胶片相关词），避免胶片风格压过肤色。
- `pose.hands` 在每条结构化 prompt 中强制追加解剖兜底。

## [0.2.0] - 2026-06-16

### Added
- Gradio WebUI（`webui.py`）：单页控制台，包含验证 / 出图 / 画廊三段式流程。
- FastAPI 后端（`api.py`）+ 任务轮询模型。
- React 19 + Vite + Tailwind 4 前端（`frontend/`），`run.ps1` 一键启动。
- `output_lifestyle_50` / `output_lifestyle_50_v2` 等批量出图 run 归档。

### Changed
- `generate_images.py` 加入 reference mode：以首张图（或上传图）作为后续 shot 的参考底图。
- `webui.py` 与 `api.py` 共用 `generate_images.run_batch`，消除重复实现。

## [0.1.0] - 2026-06-15

### Added
- `generate_images.py` 首批版本：基于 `urllib` 的同步批量图像生成器，支持 b64/URL 双模式、重试、断点续传。
- 顶层 `prompts.json`：场景库 + realism framework + scene library 第一版（50 个生活场景）。
- 真实感人像 Prompt 工程方法论（`真实感人像Prompt工程方法论.md`）：16 章结构化编写方法。
- `tests/test_generate_images.py`：提示词加载、占位符替换、结构化序列化、文件安全校验。
- `docs/plans/2026-06-15-batch-image-generation-design.md` 与 implementation 文档。

## [0.0.1] - 2026-06-14

### Added
- 仓库初始化；`generate_images.py` 雏形脚本。
