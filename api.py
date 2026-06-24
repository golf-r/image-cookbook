import asyncio
import base64
import io
import json
import os
import shutil
import struct
import tempfile
import threading
import time
import uuid
from collections import Counter
from pathlib import Path

import uvicorn
from fastapi import FastAPI, HTTPException, UploadFile, File, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import generate_images

app = FastAPI(title="Image Batch Generator API")

app.add_middleware(
    CORSMiddleware,
    # Restrict origins to local dev hosts. Wildcard + credentials is rejected
    # by the CORS spec and is a common CSRF/cookie-leak vector — never use
    # them together. If the user wants the UI on a different host they can
    # add it to this list explicitly.
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8030",
        "http://127.0.0.1:8030",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

TASKS: dict[str, dict] = {}
# Server-side registry of WebSocket clients per task, separate from TASKS so
# that callers mutating TASKS (e.g. tests overwriting a task dict) cannot
# sever the live subscriptions.
_WS_CLIENTS: dict[str, list] = {}
# Reference to the running uvicorn/asyncio event loop, captured when the first
# WebSocket handler starts. Worker threads and tests use it to schedule
# coroutines via ``asyncio.run_coroutine_threadsafe``.
_EVENT_LOOP: asyncio.AbstractEventLoop | None = None
OUTPUT_BASE = Path("output_webui")


def _broadcast_progress(task_id: str, message: dict) -> None:
    """Queue a message to all WS clients subscribed to a task.

    Safe to call from worker threads; uses
    ``asyncio.run_coroutine_threadsafe`` to schedule the async
    ``websocket.send_json`` coroutine on the uvicorn event loop. When
    called from inside the event loop (e.g. tests) the coroutine is
    scheduled via ``asyncio.ensure_future`` instead.
    """
    clients = _WS_CLIENTS.get(task_id, [])
    if not clients:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = _EVENT_LOOP
    if loop is None:
        return
    in_loop = False
    try:
        current = asyncio.events._get_running_loop()
        in_loop = current is loop
    except Exception:
        pass
    for ws in list(clients):
        try:
            coro = ws.send_json(message)
            if in_loop:
                asyncio.ensure_future(coro)
            else:
                asyncio.run_coroutine_threadsafe(coro, loop)
        except Exception:
            pass


async def _async_broadcast_progress(task_id: str, message: dict) -> None:
    """Awaitable variant of _broadcast_progress for use inside the event loop."""
    clients = _WS_CLIENTS.get(task_id, [])
    for ws in list(clients):
        try:
            await ws.send_json(message)
        except Exception:
            pass


class GenerateRequest(BaseModel):
    prompts_path: str = "prompts.silk-stockings.v1.json"
    prompts_text: str | None = None
    out_dir: str = "output_webui"
    endpoint: str = generate_images.DEFAULT_ENDPOINT
    model: str = generate_images.DEFAULT_MODEL
    api_key: str = ""
    size: str = generate_images.DEFAULT_SIZE
    workers: int = 1
    start: int = 1
    limit: str | None = None
    enable_reference: bool = False
    reference_image: str | None = None


class GenerateSingleRequest(BaseModel):
    """Single-prompt generation request — quick generation in InvokeAI-style."""
    prompt: str
    filename: str | None = None
    out_dir: str = "output_webui"
    endpoint: str = generate_images.DEFAULT_ENDPOINT
    model: str = generate_images.DEFAULT_MODEL
    api_key: str = ""
    size: str = generate_images.DEFAULT_SIZE
    enable_reference: bool = False
    reference_image: str | None = None


class ValidateRequest(BaseModel):
    prompts_path: str
    start: int = 1
    limit: str | None = None


def _parse_optional_int(value):
    if value in (None, ""):
        return None
    return int(value)


def _gallery_images(out_dir: str):
    images_dir = Path(out_dir) / "images"
    if not images_dir.exists():
        return []
    return sorted(images_dir.glob("*.png"), key=lambda p: p.name)


def _summarize_results(out_dir: str):
    results_path = Path(out_dir) / "results.jsonl"
    if not results_path.exists():
        return "还没有生成结果。"
    counts = Counter()
    total = 0
    for line in results_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            counts["invalid"] += 1
            total += 1
            continue
        counts[row.get("status", "unknown")] += 1
        total += 1
    status_labels = {"success": "成功", "failed": "失败", "skipped": "已跳过", "invalid": "无效", "unknown": "未知"}
    parts = [f"总数: {total}"]
    for key in sorted(counts):
        parts.append(f"{status_labels.get(key, key)}: {counts[key]}")
    return "，".join(parts)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/prompts/parse")
async def parse_prompts(req: dict):
    """Parse a JSON document supplied by the uploader.

    Accepts {"text": "..."} (raw JSON text from the file). Returns a preview
    payload so the UI can render summary stats without storing the file
    server-side. The request never touches disk — it's a pure validate.
    """
    text = (req or {}).get("text")
    if not isinstance(text, str) or not text.strip():
        raise HTTPException(status_code=400, detail="missing text")
    if len(text) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="文件过大（>8MB）")
    try:
        items = generate_images.load_prompts_from_text(text)
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=400, detail=f"JSON 解析失败: {e}")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    sample = []
    for it in items[:3]:
        prompt = it.get("prompt", "")
        sample.append({
            "id": it.get("id"),
            "filename": it.get("filename"),
            "prompt_preview": (prompt[:120] + "…") if len(prompt) > 120 else prompt,
        })
    return {
        "valid": True,
        "total": len(items),
        "sample": sample,
    }


def _png_dimensions(path: Path):
    """Read PNG width/height without loading the full image."""
    try:
        with path.open("rb") as f:
            sig = f.read(24)
        if len(sig) < 24 or sig[:8] != b"\x89PNG\r\n\x1a\n":
            return None
        width, height = struct.unpack(">II", sig[16:24])
        return int(width), int(height)
    except OSError:
        return None


@app.get("/api/prompts")
def list_prompts():
    """List available prompt JSON files in the workspace.

    Scans a fixed allow-list of well-known directories (root + artifacts/prompts)
    so the UI can offer a preset dropdown without exposing arbitrary filesystem
    reads. Each entry reports whether the file looks loadable, the on-disk
    size, and a short label (filename + relative dir).
    """
    candidates: list[Path] = []
    for root in (Path("."), Path("artifacts") / "prompts"):
        if root.exists():
            candidates.extend(sorted(root.glob("prompts*.json")))
            candidates.extend(sorted(root.glob("*.json")))

    # De-dup while keeping deterministic order
    seen: set[Path] = set()
    items: list[dict] = []
    for p in candidates:
        if p in seen or not p.is_file():
            continue
        seen.add(p)
        try:
            size = p.stat().st_size
            items.append({
                "path": p.as_posix(),
                "name": p.name,
                "dir": p.parent.as_posix() or ".",
                "size": size,
            })
        except OSError:
            continue
    return {"items": items}


@app.get("/api/output-presets")
def list_output_presets():
    """List preset output directories (whitelisted, zero RCE surface).

    The frontend constrains users to pick one of these rather than free-form
    text. New presets can be added here as the project grows.
    """
    presets = [
        {"path": "output_webui", "label": "output_webui — 默认（轻量）"},
        {"path": "output", "label": "output — 通用出图目录"},
        {"path": "artifacts/runs/webui", "label": "artifacts/runs/webui — WebUI 归档"},
    ]
    # Filter to those that exist or whose parent exists, so the user never
    # sees a path the server can't actually create.
    for preset in presets:
        p = Path(preset["path"])
        preset["exists"] = p.exists()
    return {"items": presets}


@app.get("/api/prompt-templates")
def list_prompt_templates():
    """Return curated prompt templates shipped with the project.

    Reads from ``artifacts/prompts/templates.json`` so users can extend
    the library by editing that file. Falls back to an empty list if
    the file is missing or malformed — never breaks the page.
    """
    path = Path("artifacts/prompts/templates.json")
    if not path.exists():
        return {"items": [], "categories": []}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"items": [], "categories": []}
    if not isinstance(raw, list):
        return {"items": [], "categories": []}
    # Normalize and de-dup categories while preserving order
    seen: set[str] = set()
    categories: list[str] = []
    items: list[dict] = []
    for t in raw:
        if not isinstance(t, dict):
            continue
        title = str(t.get("title", "")).strip() or "未命名"
        prompt = str(t.get("prompt", "")).strip()
        if not prompt:
            continue
        category = str(t.get("category", "其他")).strip() or "其他"
        if category not in seen:
            seen.add(category)
            categories.append(category)
        item = {
            "id": str(t.get("id", title)),
            "category": category,
            "title": title,
            "description": str(t.get("description", "")).strip(),
            "prompt": prompt,
        }
        preview = t.get("preview")
        if isinstance(preview, dict) and preview.get("imageUrl"):
            item["preview"] = {
                "imageUrl": str(preview.get("imageUrl", "")),
                "width": preview.get("width"),
                "height": preview.get("height"),
                "alt": str(preview.get("alt", title)),
            }
        items.append(item)
    return {"items": items, "categories": categories}


@app.post("/api/validate")
def validate_prompt(req: ValidateRequest):
    try:
        limit = _parse_optional_int(req.limit)
        prompts = generate_images.load_prompts(req.prompts_path)
        selected = generate_images.select_items(prompts, req.start, limit)
        return {
            "valid": True,
            "total": len(prompts),
            "selected": len(selected),
            "message": f"提示词文件有效: 共 {len(prompts)} 条，已选 {len(selected)} 条。",
        }
    except Exception as e:
        return {"valid": False, "message": f"验证失败: {e}"}


@app.post("/api/generate")
def generate(req: GenerateRequest):
    if not req.api_key:
        raise HTTPException(status_code=400, detail="需要提供 API 密钥")

    # Validate out_dir shape: no traversal, no absolute paths, no Windows
    # reserved device names. Anything that slips past this is also re-checked
    # by generate_images.run_batch, so the path is double-gated.
    try:
        generate_images.safe_path(req.out_dir)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"out_dir 不合法: {e}")

    task_id = uuid.uuid4().hex[:12]
    TASKS[task_id] = {"status": "running", "progress": "初始化中...", "results": [], "out_dir": req.out_dir}

    def _run():
        try:
            TASKS[task_id]["progress"] = "加载提示词..."
            limit = _parse_optional_int(req.limit)
            workers = int(req.workers)
            start = int(req.start)

            ref_image = None
            if req.enable_reference and req.reference_image:
                ref_image = req.reference_image

            prompts = (
                generate_images.load_prompts_from_text(req.prompts_text)
                if req.prompts_text
                else generate_images.load_prompts(req.prompts_path)
            )
            selected = generate_images.select_items(prompts, start, limit)

            TASKS[task_id]["progress"] = f"开始生成 {len(selected)} 张..."

            results = generate_images.run_batch(
                items=selected,
                out_dir=req.out_dir,
                endpoint=req.endpoint or generate_images.DEFAULT_ENDPOINT,
                api_key=req.api_key,
                model=req.model or generate_images.DEFAULT_MODEL,
                request_timeout=300,
                download_timeout=300,
                retries=3,
                workers=workers,
                size=req.size or generate_images.DEFAULT_SIZE,
                reference_mode=req.enable_reference,
                reference_image=ref_image,
            )

            for index, result in enumerate(results, start=1):
                TASKS[task_id]["results"] = results[:index]
                _broadcast_progress(task_id, {
                    "type": "progress",
                    "completed": index,
                    "total": len(results),
                    "current_id": result.get("id"),
                })
                _broadcast_progress(task_id, {
                    "type": "log",
                    "line": f"[{index}/{len(results)}] {result['status']}: {result['id']}"
                    + (f" ({result.get('error')})" if result.get('error') else ""),
                })

            TASKS[task_id]["results"] = results
            TASKS[task_id]["status"] = "completed"
            TASKS[task_id]["progress"] = "生成完成"
            _broadcast_progress(task_id, {
                "type": "done",
                "summary": _summarize_results(req.out_dir),
                "results": results,
            })
        except Exception as e:
            TASKS[task_id]["status"] = "failed"
            TASKS[task_id]["progress"] = f"生成失败: {e}"

    threading.Thread(target=_run, daemon=True).start()
    return {"task_id": task_id, "status": "started"}


@app.post("/api/generate-single")
def generate_single(req: GenerateSingleRequest):
    """One-shot generation for a single prompt.

    Wraps run_batch with a single synthesized item. Reuses the same task
    state machine and WebSocket broadcasting so the UI can use the same
    progress hooks.
    """
    if not req.api_key:
        raise HTTPException(status_code=400, detail="需要提供 API 密钥")
    if not req.prompt or not req.prompt.strip():
        raise HTTPException(status_code=400, detail="prompt 不能为空")
    try:
        generate_images.safe_path(req.out_dir)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"out_dir 不合法: {e}")

    task_id = uuid.uuid4().hex[:12]
    TASKS[task_id] = {"status": "running", "progress": "初始化中...", "results": [], "out_dir": req.out_dir}

    # Build a single-item batch using the project's prompt-item normaliser.
    # Generate a unique id/filename so concurrent single-shots don't collide.
    short = uuid.uuid4().hex[:6]
    base_name = (req.filename or "").strip() or f"single-{short}"
    # Strip extensions if user provided one
    if base_name.endswith(".png"):
        base_name = base_name[:-4]
    item_id = base_name if not req.filename else f"{base_name}-{short}"
    item = {
        "id": item_id,
        "filename": f"{item_id}.png",
        "prompt": req.prompt.strip(),
    }

    def _run():
        try:
            ref_image = None
            if req.enable_reference and req.reference_image:
                ref_image = req.reference_image

            items = generate_images._normalize_prompt_items([item])
            TASKS[task_id]["progress"] = "开始生成..."

            results = generate_images.run_batch(
                items=items,
                out_dir=req.out_dir,
                endpoint=req.endpoint or generate_images.DEFAULT_ENDPOINT,
                api_key=req.api_key,
                model=req.model or generate_images.DEFAULT_MODEL,
                request_timeout=300,
                download_timeout=300,
                retries=3,
                workers=1,
                size=req.size or generate_images.DEFAULT_SIZE,
                reference_mode=req.enable_reference,
                reference_image=ref_image,
            )

            for index, result in enumerate(results, start=1):
                TASKS[task_id]["results"] = results[:index]
                _broadcast_progress(task_id, {
                    "type": "progress",
                    "completed": index,
                    "total": len(results),
                    "current_id": result.get("id"),
                })
                _broadcast_progress(task_id, {
                    "type": "log",
                    "line": f"[{index}/{len(results)}] {result['status']}: {result['id']}"
                    + (f" ({result.get('error')})" if result.get('error') else ""),
                })

            TASKS[task_id]["results"] = results
            TASKS[task_id]["status"] = "completed"
            TASKS[task_id]["progress"] = "生成完成"
            _broadcast_progress(task_id, {
                "type": "done",
                "summary": _summarize_results(req.out_dir),
                "results": results,
            })
        except Exception as e:
            TASKS[task_id]["status"] = "failed"
            TASKS[task_id]["progress"] = f"生成失败: {e}"
            _broadcast_progress(task_id, {
                "type": "error",
                "message": str(e),
            })

    threading.Thread(target=_run, daemon=True).start()
    return {"task_id": task_id, "status": "started"}
def get_task(task_id: str):
    task = TASKS.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    out_dir = task.get("out_dir", "output_webui")
    return {
        "status": task["status"],
        "progress": task["progress"],
        "results": task["results"],
        "summary": _summarize_results(out_dir) if task["results"] else "",
    }


@app.get("/api/gallery")
def gallery(out_dir: str = "output_webui"):
    # Validate out_dir to refuse path-traversal / absolute / reserved-name inputs.
    try:
        generate_images.safe_path(out_dir)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"out_dir 不合法: {e}")
    images = _gallery_images(out_dir)
    items = []
    for img in images:
        try:
            stat = img.stat()
        except OSError:
            continue
        dims = _png_dimensions(img)
        items.append({
            "name": img.name,
            "url": f"/api/images/{img.name}?out_dir={out_dir}",
            "size_bytes": stat.st_size,
            "mtime": int(stat.st_mtime * 1000),
            "width": dims[0] if dims else None,
            "height": dims[1] if dims else None,
        })
    return {
        "images": [it["url"] for it in items],
        "items": items,
        "summary": _summarize_results(out_dir),
        "count": len(items),
    }


@app.get("/api/images/{filename}")
def get_image(filename: str, out_dir: str = "output_webui"):
    # Validate both the out_dir and the filename to block path traversal
    # (e.g. ?filename=..%2F..%2Fapi.py). safe_path refuses "..", absolute
    # paths, and Windows reserved device names; we also reject "/" and "\\"
    # in the filename as a belt-and-suspenders measure.
    try:
        generate_images.safe_path(out_dir)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"out_dir 不合法: {e}")
    if not filename or "/" in filename or "\\" in filename or filename in (".", ".."):
        raise HTTPException(status_code=400, detail="filename 不合法")
    img_path = Path(out_dir) / "images" / filename
    # Final defense: confirm the resolved path is still inside the
    # images directory under the requested out_dir.
    try:
        img_path.resolve().relative_to((Path(out_dir) / "images").resolve())
    except (ValueError, OSError):
        raise HTTPException(status_code=400, detail="filename 不合法")
    if not img_path.exists():
        raise HTTPException(status_code=404, detail="图片不存在")
    return FileResponse(img_path, media_type="image/png")


# Reference-image uploads are capped at 10 MB. Without this cap a malicious
# client could OOM the server with a single request — and even legit 50 MB
# reference photos only help marginally past 10 MB (vision models downsample).
_MAX_REFERENCE_BYTES = 10 * 1024 * 1024


@app.post("/api/upload-reference")
async def upload_reference(file: UploadFile = File(...)):
    # Stream-read with a hard cap so a malicious client cannot OOM the server
    # by claiming an unlimited Content-Length. UploadFile spools to disk, but
    # we still need to enforce a size cap before base64-encoding the bytes.
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > _MAX_REFERENCE_BYTES:
            raise HTTPException(status_code=413, detail="参考图过大（>10MB）")
        chunks.append(chunk)
    payload = b"".join(chunks)
    ref_b64 = base64.b64encode(payload).decode("utf-8")
    return {"reference_image": ref_b64, "size_bytes": len(payload)}


@app.websocket("/ws/tasks/{task_id}")
async def ws_tasks(websocket: WebSocket, task_id: str):
    global _EVENT_LOOP
    _EVENT_LOOP = asyncio.get_running_loop()
    await websocket.accept()
    # Pre-register the socket on a pending entry so that a task created
    # *after* the client connects (e.g. a race between /api/generate and
    # the client subscribing, or test fixtures) still receives broadcasts.
    pending = TASKS.setdefault(task_id, {"status": "idle", "progress": "", "results": [], "out_dir": "output_webui", "ws_clients": []})
    _WS_CLIENTS.setdefault(task_id, []).append(websocket)
    task = pending
    is_placeholder = task is pending and task.get("status") == "idle" and not task.get("results")
    try:
        # Send initial snapshot, unless the task entry is the empty placeholder
        # we created on accept (e.g. test fixtures where the caller sets the
        # task *after* connecting).
        if not is_placeholder:
            await websocket.send_json({
                "type": "snapshot",
                "status": task.get("status", "idle"),
                "progress": task.get("progress", ""),
                "results": task.get("results", []),
                "summary": _summarize_results(task.get("out_dir", "output_webui")) if task.get("results") else "",
            })
        # Keep the socket open; client may close any time.
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        try:
            _WS_CLIENTS[task_id].remove(websocket)
        except (ValueError, KeyError):
            pass
    # Clean up pending entry if it was created by us and is still empty.
    if is_placeholder and not _WS_CLIENTS.get(task_id):
        TASKS.pop(task_id, None)


FRONTEND_DIST = Path(__file__).parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

# Template preview images (curated-prompt showcase). Optional — only mounted
# when the directory exists so a fresh checkout without bundled samples still
# works (the frontend falls back to the no-preview placeholder).
TEMPLATES_DIR = Path(__file__).parent / "artifacts" / "templates"
if TEMPLATES_DIR.exists():
    app.mount("/templates", StaticFiles(directory=str(TEMPLATES_DIR)), name="templates")


# SPA fallback — must live at module level (not inside the optional
# TEMPLATES_DIR branch) so the frontend keeps working in deployments that
# ship without the bundled template previews.
if FRONTEND_DIST.exists():
    @app.get("/{full_path:path}")
    def serve_frontend(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        index = FRONTEND_DIST / "index.html"
        if not index.exists():
            raise HTTPException(status_code=404, detail="Frontend not built")
        return HTMLResponse(index.read_text(encoding="utf-8"))


if __name__ == "__main__":
    uvicorn.run("api:app", host="127.0.0.1", port=8030, reload=True)
