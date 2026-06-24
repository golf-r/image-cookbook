# 使用指南

> 端到端使用说明：CLI、Svelte PWA 面板、提示词模板、故障排查。

## 1. 环境准备

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

`requirements.txt` 锁定：
- `fastapi` + `uvicorn` —— FastAPI 后端
- `pydantic` —— 请求体校验
- `Pillow` —— 输出图尺寸校正

Node.js 18+ 用于构建前端（`cd frontend && npm install && npm run build`）。

## 2. 准备 API 密钥

```bash
# Windows PowerShell
$env:IMAGE_API_KEY = "sk-..."

# Windows cmd
set IMAGE_API_KEY=sk-...

# macOS / Linux
export IMAGE_API_KEY="sk-..."
```

CLI 模式从环境变量读密钥；前端面板把密钥写入浏览器 `localStorage`（同源保护，不外发）。

> 默认 endpoint 是 `https://codex.maynor1024.live/v1/images/generations`，模型是 `gpt-image-2`。
> 如需更换，前端在右上角齿轮里改，CLI 通过 `--endpoint --model` 传入。

## 3. CLI 批量出图

### 3.1 最简调用

```bash
python generate_images.py \
  --prompts artifacts/prompts/prompts.shots.generated.gpt-img2.woman-portrait.v2.json
```

### 3.2 常用参数

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `--prompts` | 必填 | 提示词 JSON 路径 |
| `--out` | `output` | 输出目录（不存在则创建） |
| `--endpoint` | codex endpoint | 自定义 API URL |
| `--model` | `gpt-image-2` | 模型名 |
| `--request-timeout` | 300 | API 请求超时（秒） |
| `--download-timeout` | 300 | 图片下载超时（秒） |
| `--retries` | 3 | 单条重试次数 |
| `--start` | 1 | 1-based 起始 shot |
| `--limit` | None | 最多跑多少条 |
| `--size` | `1024x1024` | 图片尺寸 |
| `--workers` | 1 | 并发数（>1 启用 ThreadPool） |
| `--reference` | False | 启用参考图一致性 |
| `--reference-image` | None | 预置参考图（PNG / base64） |

### 3.3 续传 / 断点

`generate_images.process_item` 会检查 `images/<id>.png` 是否存在：

- 存在 → 写入 `results.jsonl` 一行 `{"status":"skipped","reason":"output_exists"}` 并跳过；
- 不存在 → 正常发请求。

所以你可以随时 `Ctrl+C` 后再次跑同一条命令，未完成的项会继续。

## 4. Svelte 5 PWA + FastAPI（推荐）

### 4.1 启动

```powershell
# Windows 一键（dev）
./run.ps1

# Windows 一键（prod 集成）
./run.ps1 -Prod
```

或手动：

```bash
# 后端
python -m uvicorn api:app --host 127.0.0.1 --port 8030 --reload

# 另开终端：前端 dev
cd frontend
npm install
npm run dev
```

打开 http://localhost:5173 / http://127.0.0.1:8030

### 4.2 操作流程

1. 右上角齿轮 → 填入 **API 端点** 和 **API 密钥**（写入 localStorage）
2. 「创作」标签 → 拖拽或点击上传 `prompts.json`，自动解析并预览前 3 条
3. 配置模型 / 尺寸 / 输出目录 / 并发
4. 「开始生成」→ 自动跳到「画廊」标签观察实时进度
5. 完成后画廊里点任意图 → Lightbox（支持滚轮缩放、拖拽平移、← → 切换、ESC 关闭）

### 4.3 REST + WS 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET`  | `/api/health` | 健康检查 |
| `POST` | `/api/prompts/parse` | 上传 JSON 文本，返回解析摘要（不落盘） |
| `POST` | `/api/generate` | 提交批量任务（接收 `prompts_text` 或 `prompts_path`） |
| `GET`  | `/api/tasks/{id}` | 拉取任务状态、结果摘要 |
| `GET`  | `/api/gallery?out_dir=...` | 列出图片（含 width / height / size / mtime） |
| `GET`  | `/api/images/{filename}?out_dir=...` | 单张图 |
| `POST` | `/api/upload-reference` | base64 编码参考图 |
| `WS`   | `/ws/tasks/{id}` | 实时进度推送（progress / log / done） |

## 5. 编写自己的提示词

### 5.1 模板起点

直接复制 `artifacts/prompts/prompts.shots.generated.gpt-img2.woman-portrait.v2.json`，改：
- `style_profile` 的灵感词
- `scene_library` 的场景条目
- `global_rules` 的约束

### 5.2 5 项自检

每条 prompt 写完后用 5 问自检：
1. 身份锁定是否有 `input_fidelity`？
2. 手部是否有动作 + 解剖兜底？
3. 场景、光线、穿搭是否来自同一个 scene pack？
4. 背景文字、logo、标签是否彻底不可读？
5. 是否删除了重复字段和重复负面词？

## 6. 故障排查

### 6.1 `ERROR: IMAGE_API_KEY environment variable is required`
- 忘了设环境变量；参考 §2。
- 把它 export 到当前 shell / PowerShell 后再启动。
- 前端模式下：右上角齿轮里填密钥。

### 6.2 任务跑到一半卡住
- 大概率是 API 限流 / 超时。`Ctrl+C` 退出后再次执行同名命令，未完成的项会续跑。
- 调小 `--workers`，调大 `--retries`。

### 6.3 图片被识别为「全身」/「多出一只手」
- `pose.hands` 后面必须接解剖兜底。
- 检查 `negative_prompt` 是否包含 `anatomically incorrect hands or fingers` 和 `duplicate or extra person`。

### 6.4 前端空白 / 找不到资源
- prod 模式下需要 `frontend/dist`：先 `cd frontend && npm run build`。
- 浏览器缓存：硬刷新（Ctrl+Shift+R）。

### 6.5 CORS 跨域错误
- 浏览器打开前端 dev server（5173）会通过 vite proxy 转发到 8030，正常无 CORS。
- prod 模式下 FastAPI 集成静态资源，同源无 CORS。
- 部署到生产时按需收窄 `api.py` 中的 `allow_origins`。

### 6.6 端口冲突
- 后端：改 `api.py` 末尾的 `port` 与 `frontend/vite.config.ts` 中的 proxy target。
- 前端：vite 自动选下一个可用端口（5173 → 5174 → 5175 …）。

## 7. 归档与清理

过程产物会进入 `artifacts/`：

- `artifacts/prompts/` —— 提示词 JSON 历史版本
- `artifacts/results/` —— `results.jsonl` 副本
- `artifacts/runs/...` —— 完整 run 目录

大体积的 `images/` 与 `responses/` 已经被 `.gitignore` 排除，源码仓库不会上传图片。
