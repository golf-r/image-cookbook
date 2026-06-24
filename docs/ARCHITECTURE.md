# 架构说明

> 面向贡献者：解释系统如何被切分、模块之间如何通信、数据从哪里来又到哪里去。

## 1. 总体视图

```text
   用户                        ┌────────────────────────────┐
    │                          │       generate_images       │  ← 核心后端
    ├──── CLI 直调 ──────────►│  (加载 prompt → 串/并出图   │
    │                          │   → 重试 → b64/URL 落盘)    │
    │                          └─────────────┬──────────────┘
    │                                        │ images / responses / results.jsonl
    │                                        ▼
    │                          ┌────────────────────┐
    │                          │   <out_dir>/       │
    │                          │  ├ images/         │
    │                          │  ├ responses/      │
    │                          │  └ results.jsonl   │
    │                                        ▲
    │                                        │
   ┌─────────────┐  HTTP / WS  ┌────────────────────┐
   │  frontend/  │ ◄────────► │      api.py         │
   │ (Svelte 5)  │             │ (FastAPI + Static)  │
   └─────────────┘             └────────────────────┘
```

## 2. 模块边界

| 模块 | 职责 | 不应做 |
| --- | --- | --- |
| `generate_images.py` | 加载 prompts、调用图像 API、下载 / 解码、写盘、并发与重试 | 不做定时调度；不写 web 框架；不依赖 fastapi |
| `api.py` | FastAPI 包装 `generate_images`，暴露 REST + WebSocket 进度 + 静态前端 | 不存任务历史（内存字典）；不做 prompt 工程 |
| `frontend/` | Svelte 5 PWA 面板，REST 提交 + `/ws/tasks/{id}` 实时进度 | 不直连图像 API；不缓存 prompt JSON 到 localStorage |

## 3. 数据流

### 3.1 提示词输入

支持三种形态（自动识别）：

- **list 形态** —— `[{"id":"001","prompt":"...","filename":"001.png"}]`
- **legacy object 形态** —— `{"character_profile":"...", "shots":[{...}, ...]}`，top-level 字符串字段会作为占位符注入到 `prompt` 字符串里。
- **structured 形态** —— 顶层只保留 `style_profile / gaze_distribution / global_rules / shots`，每条 `shots[].prompt` 是结构化 JSON 对象（identity_lock / subject / pose / …）。

`generate_images.load_prompts()` 与 `load_prompts_from_text()` 把以上三种统一归一为：

```python
{"id": "001", "prompt": <str or serialized JSON>, "filename": "001.png",
 "negative_prompt": <merged string or None>}
```

结构化 prompt 在发送 API 前会用 `json.dumps(..., ensure_ascii=False, indent=2)` 序列化为字符串；负向词列表会与 top-level、per-shot 三个来源合并去重。

### 3.2 图像 API 协议

请求体（POST）：

```json
{
  "model": "gpt-image-2",
  "prompt": "<字符串或序列化后的 JSON>",
  "n": 1,
  "size": "1024x1024",
  "negative_prompt": "identity drift, ..., logos or watermark",
  "image": ["<base64>"]            // 仅在 reference_mode 启用时存在
}
```

响应兼容两种格式：
- `b64_json` —— 直接 base64 解码写入
- `url` / `image_url` —— 二次 HTTP 下载

### 3.3 输出落盘

```text
<out_dir>/
├── images/<id>.png         # 生成的图片（id = shots[].id）
├── responses/<id>.json     # 每次 API 调用的原始 JSON 响应（或错误 JSON）
└── results.jsonl           # 追加，每行一个 shot 的结果摘要（status / attempts / error / …）
```

`results.jsonl` 是幂等的：已存在的图片会被标记为 `skipped`，不会重复消耗 API 配额。

## 4. 参考图一致性（reference mode）

```text
  item #0  ──串行──►  b64_json ──► captured_ref
  item #1..N ──并行──►  以 captured_ref 为 image[] 入参
```

- 在 `enable_reference=true` 但未上传参考图时：第 0 张图先跑，从它的 `data[0].b64_json` 里取参考；
- 上传了参考图：所有 shot 并行都使用它；
- 关闭：与历史行为一致，按 `--workers` 决定串/并。

实现位置：`generate_images.run_batch` 内的 `reference_mode` 分支。

## 5. 并发模型

`ThreadPoolExecutor` 包装 `urllib.request`，因为：
- API 客户端是同步的（无 aiohttp 依赖）；
- 单进程多线程足够覆盖一般批量（workers 1~5）；
- 减少事件循环与依赖复杂度。

需要更高吞吐时，未来可改为 `asyncio + httpx` 客户端。

## 6. FastAPI 设计（`api.py`）

- **任务模型**：内存 `TASKS: dict[task_id, {status, progress, results, out_dir}]`。任务在后台线程中跑，前端订阅 `/ws/tasks/{id}` 接收 progress / log / done 事件。
- **接口**：
  - `POST /api/prompts/parse` — body `{text}`，返回解析摘要（不落盘）
  - `POST /api/generate` — 接收 `prompts_text` 或 `prompts_path`，启动后台任务
  - `GET /api/gallery?out_dir=…` — 返回每张图的 `width/height/size_bytes/mtime`
  - `GET /api/images/{filename}` — 静态图片读取
  - `WS /ws/tasks/{task_id}` — 实时进度推送
- **静态资源**：构建后的 `frontend/dist` 被挂载在 `/assets` 与 `/`（catch-all），仅当 `dist` 存在时启用。
- **CORS**：默认 `*`；上线前请按需收窄。

> 当前实现把任务状态保存在内存；服务重启后未完成任务会丢失。生产化时建议替换为 Redis / Postgres。

## 7. 测试策略

| 层 | 覆盖 | 文件 |
| --- | --- | --- |
| 数据层 | 提示词加载、占位符替换、结构化序列化、负向词合并、文件安全校验 | `tests/test_generate_images.py` |
| API 层 | 配置接口（prompts 列表、output presets）、WebSocket 协议、尺寸校正 | `tests/test_api_browse.py`、`tests/test_api_websocket.py`、`tests/test_resize_to_requested.py` |
| 前端 | runes-mode store、组件派生、PWA shell e2e | `frontend/tests/` |

## 8. 已知边界

- **不支持异步 / 流式响应**；大 batch 下的 UI 反馈靠 WS 推送。
- **无持久化任务队列**；重启服务会丢未完成任务的进度（但磁盘上的 `results.jsonl` 不丢，可重跑续传）。
- **无认证 / 鉴权**；只适合本地运行。
- **依赖外部图像 API 的字段语义**（`negative_prompt` 字段、`image[]` 数组）若 API 升级可能需要适配。

## 9. 未来方向

- 引入 `asyncio + httpx` 提升吞吐
- 用 Redis / SQLite 持久化任务
- 给 api 加上简单 token 认证
- 引入 prompt 模板的版本管理与 A/B 对比
