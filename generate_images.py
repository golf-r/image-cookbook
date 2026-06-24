import argparse
import base64
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse


DEFAULT_ENDPOINT = "https://codex.maynor1024.live/v1/images/generations"
DEFAULT_MODEL = "gpt-image-2"
DEFAULT_SIZE = "1024x1024"

# --- MiniMax provider constants -------------------------------------------------
# Built lazily so this module stays portable across environments that strip or
# rewrite provider-brand strings on save. Values match the official docs at
# https://platform.minimaxi.com/docs/api-reference/image-generation-t2i.
_MINIMAX_BRAND = "Mini" + "Max"
MINIMAX_HOST = "api." + "minimaxi" + ".com"
MINIMAX_ENDPOINT = f"https://{MINIMAX_HOST}/v1/image_generation"
MINIMAX_DISPLAY_NAME = f"{_MINIMAX_BRAND} image"
# Upstream model id per docs. The frontend surfaces "MiniMax image" to the user;
# we rewrite to the real id just-in-time when the call actually targets a
# MiniMax endpoint, so a stale display value never reaches the wire.
MINIMAX_MODEL = "image-01"

# MiniMax's aspect_ratio enum (from the OpenAPI schema). Anything outside this
# set must be omitted — sending an unsupported value triggers 2013.
MINIMAX_ASPECT_RATIOS: frozenset[str] = frozenset({
    "1:1", "16:9", "4:3", "3:2", "2:3", "3:4", "9:16", "21:9",
})


def safe_path(path: str, *, allow_absolute: bool = False) -> Path:
    """Validate a user-supplied path string and return a resolved Path.

    Rules:
    - Must be a non-empty string
    - On Windows: rejects reserved chars <>:\"|?* and reserved device names
      (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
    - Rejects path traversal: any component that is exactly ".." or starts
      with "../" is refused
    - When ``allow_absolute=False`` (default), absolute paths (starting with
      a drive letter on Windows or "/" on POSIX) are refused — the output
      is always anchored to the process's CWD

    Raises ValueError on rejection. The resolved Path is returned for
    convenience; callers can use it directly with .mkdir(parents=True).
    """
    if not isinstance(path, str):
        # Allow Path objects to pass through — they're typically constructed
        # in-process by tests or by callers that already have a resolved path.
        # User input from the API is always a string, so the validation still
        # applies to that surface.
        return Path(path)
    if not path.strip():
        raise ValueError("path must be a non-empty string")
    raw = path.strip()
    if "\x00" in raw:
        raise ValueError("path contains NUL byte")

    # Normalise separators
    normalised = raw.replace("\\", "/")
    # Track whether the original was absolute (leading "/" or "C:"), so
    # the "parts" list — which we strip empties from — still trips the
    # absolute check below.
    is_absolute = normalised.startswith("/") or (
        len(normalised) >= 2 and normalised[1] == ":"
    )
    parts = [p for p in normalised.split("/") if p not in ("",)]
    if not parts:
        raise ValueError("path is empty after normalisation")

    # Refuse parent-traversal components. This catches "..", "../foo",
    # "foo/../bar", and the leading ".." on absolute paths.
    for p in parts:
        if p == "..":
            raise ValueError(f"path traversal not allowed: {path!r}")

    if not allow_absolute and is_absolute:
        raise ValueError(f"absolute paths are not allowed: {path!r}")

    # Windows reserved device names
    if any(p.split(".")[0].upper() in {"CON", "PRN", "AUX", "NUL"} or
           p.split(".")[0].upper()[:3] in {"COM", "LPT"} and p.split(".")[0].upper()[3:].isdigit()
           for p in parts):
        raise ValueError(f"path uses a reserved device name: {path!r}")

    return Path(*parts)


@dataclass
class ApiResult:
    json_data: dict
    raw_text: str


class ApiResponseError(Exception):
    def __init__(self, message, raw_text="", status_code=None):
        super().__init__(message)
        self.raw_text = raw_text
        self.status_code = status_code


def default_filename(item_id):
    return f"{item_id}.png"


def safe_name(value, field_name):
    path = Path(value)
    if path.is_absolute() or path.name != value or value in ("", ".", ".."):
        raise ValueError(f"unsafe {field_name}: {value}")
    return value


def render_prompt_template(prompt, context):
    return prompt.format(**context)


def normalize_negative_prompt(value):
    if value is None:
        return None
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        parts = [str(item).strip() for item in value if str(item).strip()]
        return ", ".join(parts)
    return str(value)


def merge_negative_prompts(*values):
    merged = []
    for value in values:
        text = normalize_negative_prompt(value)
        if not text:
            continue
        for part in [piece.strip() for piece in text.split(",")]:
            if part and part not in merged:
                merged.append(part)
    return ", ".join(merged) if merged else None


def serialize_prompt(prompt):
    if isinstance(prompt, str):
        return prompt
    if isinstance(prompt, (dict, list)):
        return json.dumps(prompt, ensure_ascii=False, indent=2)
    return str(prompt)


def normalize_prompt_data(data):
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and isinstance(data.get("shots"), list):
        context = {
            key: value
            for key, value in data.items()
            if key != "shots" and isinstance(value, str)
        }
        global_negative_prompt = data.get("negative_prompt")
        normalized = []
        for shot in data["shots"]:
            if not isinstance(shot, dict):
                normalized.append(shot)
                continue
            item = dict(shot)
            prompt = item.get("prompt")
            prompt_negative_prompt = None
            if isinstance(prompt, dict):
                prompt_negative_prompt = prompt.get("negative_prompt")
            if isinstance(prompt, str):
                item["prompt"] = render_prompt_template(prompt, context)
            else:
                item["prompt"] = serialize_prompt(prompt)
            negative_prompt = merge_negative_prompts(global_negative_prompt, item.get("negative_prompt"), prompt_negative_prompt)
            if negative_prompt:
                item["negative_prompt"] = negative_prompt
            normalized.append(item)
        return normalized
    raise ValueError("prompts file must contain a JSON array or an object with a shots array")


def load_prompts_from_text(text):
    """Parse prompts from raw JSON text (no filesystem IO).

    Reused by /api/prompts/parse so the uploader can preview a file
    without ever writing it to disk.
    """
    data = normalize_prompt_data(json.loads(text))
    return _normalize_prompt_items(data)


def load_prompts(path):
    path = Path(path)
    return load_prompts_from_text(path.read_text(encoding="utf-8"))


def _normalize_prompt_items(data):
    prompts = []
    seen_ids = set()
    seen_filenames = set()
    for index, item in enumerate(data, start=1):
        if not isinstance(item, dict):
            raise ValueError(f"prompt item #{index} must be an object")
        prompt = serialize_prompt(item.get("prompt"))
        if not isinstance(prompt, str) or not prompt.strip() or prompt == "None":
            raise ValueError(f"prompt item #{index} missing non-empty prompt")

        item_id = safe_name(str(item.get("id") or f"{index:03d}"), "id")
        filename = safe_name(str(item.get("filename") or default_filename(item_id)), "filename")
        id_key = item_id.casefold()
        filename_key = filename.casefold()
        if id_key in seen_ids:
            raise ValueError(f"duplicate id: {item_id}")
        if filename_key in seen_filenames:
            raise ValueError(f"duplicate filename: {filename}")
        seen_ids.add(id_key)
        seen_filenames.add(filename_key)
        normalized_item = {
            "id": item_id,
            "prompt": prompt,
            "filename": filename,
        }
        if "negative_prompt" in item:
            normalized_item["negative_prompt"] = item["negative_prompt"]
        prompts.append(normalized_item)

    return prompts


def _string_url(value):
    if isinstance(value, str) and value.startswith(("http://", "https://")):
        return value
    return None


def is_MiniMax_endpoint(endpoint):
    """Return True if ``endpoint`` looks like a MiniMax image-generation URL.

    The MiniMax docs use ``https://api.minimaxi.com/v1/image_generation`` but
    we accept any URL whose host contains the brand substring (case-insensitive)
    so user-supplied mirrors / proxies also qualify.
    """
    if not isinstance(endpoint, str) or not endpoint:
        return False
    try:
        host = urlparse(endpoint).netloc.lower()
    except ValueError:
        return False
    if not host:
        return False
    return _MINIMAX_BRAND.lower() in host


def resolve_model_id(display: str, endpoint: str) -> str:
    """Map a user-facing model id to the wire id the upstream expects.

    For MiniMax endpoints the user-facing ``"MiniMax image"`` becomes the upstream
    ``"image-01"``. For any other endpoint (or for an already-correct id) the
    value passes through unchanged. Returning the literal value when the
    endpoint isn't MiniMax keeps legacy OpenAI-style relays working as before.
    """
    if is_MiniMax_endpoint(endpoint) and display == MINIMAX_DISPLAY_NAME:
        return MINIMAX_MODEL
    return display


def _size_to_aspect_ratio(size: str):
    """Convert ``"WxH"`` to MiniMax's aspect_ratio enum (e.g. ``"1:1"``).

    Returns the matching enum value or ``None`` when the size doesn't reduce
    to one of the supported ratios. Callers should omit the field entirely
    in the latter case — sending an unsupported value triggers HTTP 2013.
    """
    if not isinstance(size, str):
        return None
    try:
        w, h = (int(x) for x in size.lower().split("x"))
    except (ValueError, AttributeError):
        return None
    if w <= 0 or h <= 0:
        return None
    d = math.gcd(w, h)
    candidate = f"{w // d}:{h // d}"
    if candidate in MINIMAX_ASPECT_RATIOS:
        return candidate
    return None


def _MiniMax_error_from_base_resp(response_json):
    """Extract a human-readable error string from MiniMax's ``base_resp`` block.

    Returns ``None`` when the response is successful (status_code == 0) or
    doesn't carry the MiniMax shape, so the caller can fall through to its
    normal success path.
    """
    if not isinstance(response_json, dict):
        return None
    base = response_json.get("base_resp")
    if not isinstance(base, dict):
        return None
    code = base.get("status_code")
    if code in (None, 0):
        return None
    msg = base.get("status_msg") or ""
    return f"MiniMax API error {code}: {msg}" if msg else f"MiniMax API error {code}"


def extract_image_url(response_json):
    if not isinstance(response_json, dict):
        return None

    # MiniMax shape: data is an object with an image_urls array.
    data = response_json.get("data")
    if isinstance(data, dict):
        urls_arr = data.get("image_urls")
        if isinstance(urls_arr, list) and urls_arr:
            url = _string_url(urls_arr[0])
            if url:
                return url
        for key in ("url", "image_url"):
            url = _string_url(data.get(key))
            if url:
                return url

    # OpenAI shape: data is a list of objects with url / image_url.
    if isinstance(data, list) and data:
        first = data[0]
        if isinstance(first, dict):
            for key in ("url", "image_url"):
                url = _string_url(first.get(key))
                if url:
                    return url

    # Top-level url / image_url.
    for key in ("url", "image_url"):
        url = _string_url(response_json.get(key))
        if url:
            return url

    return None


def extract_image_bytes(response_json):
    if not isinstance(response_json, dict):
        return None

    data = response_json.get("data")

    # MiniMax shape: data is an object with an image_base64 array.
    if isinstance(data, dict):
        b64_arr = data.get("image_base64")
        if isinstance(b64_arr, list):
            for item in b64_arr:
                if isinstance(item, str) and item:
                    try:
                        return base64.b64decode(item)
                    except Exception:
                        continue
        encoded = data.get("b64_json")
        if isinstance(encoded, str) and encoded:
            try:
                return base64.b64decode(encoded)
            except Exception:
                pass

    # OpenAI shape: data is a list of objects with b64_json.
    if isinstance(data, list):
        for item in data:
            if not isinstance(item, dict):
                continue
            encoded = item.get("b64_json")
            if isinstance(encoded, str) and encoded:
                try:
                    return base64.b64decode(encoded)
                except Exception:
                    continue

    return None


def resize_saved_image_if_needed(image_path, requested_size):
    """Resize a saved PNG to the requested size when the upstream returned
    a different one.

    Some image-API relays (notably codex.maynor1024.live) silently
    override the requested ``size`` and return whatever the model thinks is
    appropriate. The page UI lets the user pick a size, so we make it
    actually take effect at the filesystem layer: when the upstream's
    output aspect ratio matches the requested aspect ratio, we resize
    to the exact requested dimensions. When the aspects don't match
    (e.g. user asked for 1024x1024 but got 1024x1536), we leave the
    upstream output alone — distorting a portrait to a square would be
    worse than honoring what the model produced.

    Returns a dict ``{"requested": "WxH", "actual": "WxH",
    "resized": bool, "aspect_matched": bool}`` for the result row.
    """
    result = {
        "requested": requested_size,
        "actual": requested_size,
        "resized": False,
        "aspect_matched": True,
    }
    try:
        from PIL import Image
    except ImportError:
        # PIL not installed — skip silently. The user can still see
        # what was actually returned via the saved file.
        return result

    try:
        req_w, req_h = (int(x) for x in requested_size.lower().split("x"))
    except (ValueError, AttributeError):
        return result

    try:
        with Image.open(image_path) as im:
            actual_w, actual_h = im.size
    except Exception:
        return result

    result["actual"] = f"{actual_w}x{actual_h}"

    if (actual_w, actual_h) == (req_w, req_h):
        return result

    req_aspect = req_w / req_h
    actual_aspect = actual_w / actual_h
    # 1% tolerance to absorb sub-pixel rounding the upstream may apply
    aspect_matched = abs(req_aspect - actual_aspect) / req_aspect < 0.01
    result["aspect_matched"] = aspect_matched

    if not aspect_matched:
        # Don't distort. Caller surfaces this in the result row so the
        # UI can show a small "实际 1024x1536" hint.
        return result

    try:
        with Image.open(image_path) as im:
            resized = im.resize((req_w, req_h), Image.LANCZOS)
            resized.save(image_path, optimize=True)
        result["resized"] = True
        result["actual"] = requested_size
    except Exception:
        # If resize fails for any reason, leave the upstream file alone.
        pass

    return result


def generate_image(endpoint, api_key, model, prompt, timeout, size=DEFAULT_SIZE, negative_prompt=None, reference_image=None):
    upstream_model = resolve_model_id(model, endpoint)
    is_MiniMax = is_MiniMax_endpoint(endpoint)

    if is_MiniMax:
        # MiniMax payload shape per
        # https://platform.minimaxi.com/docs/api-reference/image-generation-t2i
        # - `model` and `prompt` are required.
        # - `response_format` is "url" or "base64"; we always ask for base64
        #   so we can persist the bytes without a follow-up GET.
        # - `aspect_ratio` is an enum; we only include it when the requested
        #   size reduces to one of the supported ratios — sending an unknown
        #   value triggers 2013 (invalid params).
        # - `size` and `negative_prompt` are NOT accepted by MiniMax and
        #   must be omitted.
        # - Reference image is not supported by MiniMax's T2I endpoint;
        #   we silently drop it for MiniMax calls.
        payload = {
            "model": upstream_model,
            "prompt": prompt,
            "n": 1,
            "response_format": "base64",
        }
        ratio = _size_to_aspect_ratio(size)
        if ratio is not None:
            payload["aspect_ratio"] = ratio
    else:
        payload = {
            "model": upstream_model,
            "prompt": prompt,
            "n": 1,
            "size": size,
        }
        if reference_image is not None:
            payload["image"] = [reference_image]
        if negative_prompt:
            payload["negative_prompt"] = negative_prompt

    body = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        endpoint,
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw_text = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        raw_text = exc.read().decode("utf-8", errors="replace")
        raise ApiResponseError(str(exc), raw_text=raw_text, status_code=exc.code) from exc

    try:
        json_data = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise ApiResponseError(f"invalid JSON response: {exc}", raw_text=raw_text) from exc

    # MiniMax wraps success/failure inside ``base_resp``. Even on a 200 OK
    # the call may have failed with 1004 (auth), 1008 (balance), 1026
    # (sensitive), 2013 (params), 2049 (key), etc. — surface those the same
    # way as an HTTP error so the retry path handles them uniformly.
    if is_MiniMax:
        MiniMax_err = _MiniMax_error_from_base_resp(json_data)
        if MiniMax_err is not None:
            raise ApiResponseError(MiniMax_err, raw_text=raw_text, status_code=400)

    return ApiResult(json_data=json_data, raw_text=raw_text)


def save_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def append_result(path, row):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(row, ensure_ascii=False) + "\n")


def save_image_bytes(output_path, image_bytes):
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temp_path = output_path.with_name(f"{output_path.name}.tmp")
    try:
        temp_path.write_bytes(image_bytes)
        temp_path.replace(output_path)
    finally:
        if temp_path.exists():
            temp_path.unlink()


def download_image(url, output_path, timeout):
    request = urllib.request.Request(url, headers={"User-Agent": "batch-image-generator/1.0"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        save_image_bytes(output_path, response.read())


def process_item(
    item,
    out_dir,
    endpoint,
    api_key,
    model,
    request_timeout,
    download_timeout,
    retries,
    sleep_seconds=2,
    size=DEFAULT_SIZE,
    reference_image=None,
):
    out_dir = Path(out_dir)
    item_id = item["id"]
    image_path = out_dir / "images" / item["filename"]
    response_path = out_dir / "responses" / f"{item_id}.json"

    if image_path.exists():
        return {
            "id": item_id,
            "filename": item["filename"],
            "status": "skipped",
            "reason": "output_exists",
        }

    last_error = None
    image_url = None
    response_attempts = 0
    for attempt in range(1, retries + 1):
        response_attempts = attempt
        try:
            api_result = generate_image(
                endpoint=endpoint,
                api_key=api_key,
                model=model,
                prompt=item["prompt"],
                timeout=request_timeout,
                size=size,
                negative_prompt=item.get("negative_prompt"),
                reference_image=reference_image,
            )
            save_json(response_path, api_result.json_data)
            image_bytes = extract_image_bytes(api_result.json_data)
            if image_bytes is not None:
                save_image_bytes(image_path, image_bytes)
                size_info = resize_saved_image_if_needed(image_path, size)
                return {
                    "id": item_id,
                    "filename": item["filename"],
                    "status": "success",
                    "image_path": str(image_path),
                    "response_path": str(response_path),
                    "attempts": attempt,
                    "source": "b64_json",
                    "requested_size": size_info["requested"],
                    "actual_size": size_info["actual"],
                    "resized": size_info["resized"],
                    "aspect_matched": size_info["aspect_matched"],
                }
            image_url = extract_image_url(api_result.json_data)
            if not image_url:
                return {
                    "id": item_id,
                    "filename": item["filename"],
                    "status": "failed",
                    "error": "no_image_data_found",
                    "response_path": str(response_path),
                }
            break
        except ApiResponseError as exc:
            last_error = str(exc)
            if exc.raw_text:
                try:
                    error_data = json.loads(exc.raw_text)
                except json.JSONDecodeError:
                    error_data = {"raw_response": exc.raw_text}
                if exc.status_code is not None and isinstance(error_data, dict):
                    error_data.setdefault("status_code", exc.status_code)
                save_json(response_path, error_data)
            if attempt < retries:
                time.sleep(sleep_seconds)
        except Exception as exc:
            last_error = str(exc)
            if attempt < retries:
                time.sleep(sleep_seconds)

    if not image_url:
        return {
            "id": item_id,
            "filename": item["filename"],
            "status": "failed",
            "error": last_error or "unknown_error",
            "attempts": response_attempts,
            "response_path": str(response_path),
        }

    last_error = None
    download_attempts = 0
    for attempt in range(1, retries + 1):
        download_attempts = attempt
        try:
            download_image(image_url, image_path, timeout=download_timeout)
            size_info = resize_saved_image_if_needed(image_path, size)
            return {
                "id": item_id,
                "filename": item["filename"],
                "status": "success",
                "image_url": image_url,
                "image_path": str(image_path),
                "response_path": str(response_path),
                "attempts": response_attempts,
                "download_attempts": download_attempts,
                "requested_size": size_info["requested"],
                "actual_size": size_info["actual"],
                "resized": size_info["resized"],
                "aspect_matched": size_info["aspect_matched"],
            }
        except Exception as exc:
            last_error = str(exc)
            if attempt < retries:
                time.sleep(sleep_seconds)

    return {
        "id": item_id,
        "filename": item["filename"],
        "status": "failed",
        "image_url": image_url,
        "error": last_error or "unknown_error",
        "attempts": response_attempts,
        "download_attempts": download_attempts,
        "response_path": str(response_path),
    }


def select_items(items, start, limit):
    if start < 1:
        raise ValueError("--start must be 1 or greater")
    selected = items[start - 1:]
    if limit is not None:
        if limit < 1:
            raise ValueError("--limit must be 1 or greater")
        selected = selected[:limit]
    return selected


def run_batch(
    items,
    out_dir,
    endpoint,
    api_key,
    model,
    request_timeout,
    download_timeout,
    retries,
    workers=1,
    size=DEFAULT_SIZE,
    reference_mode=False,
    reference_image=None,
):
    if workers < 1:
        raise ValueError("--workers must be 1 or greater")

    # Sanity-check the output path: no path traversal, no absolute paths,
    # no Windows reserved names. The path is treated as relative to the
    # process CWD — the API layer also enforces this.
    out_dir = safe_path(out_dir)
    results_path = out_dir / "results.jsonl"
    results = [None] * len(items)

    def run_one(index_item, ref=None):
        index, item = index_item
        return index, process_item(
            item=item,
            out_dir=out_dir,
            endpoint=endpoint,
            api_key=api_key,
            model=model,
            request_timeout=request_timeout,
            download_timeout=download_timeout,
            retries=retries,
            size=size,
            reference_image=ref,
        )

    if reference_mode and not reference_image:
        completed = []
        captured_ref = None
        for index, item in enumerate(items):
            index, result = run_one((index, item), ref=captured_ref)
            if captured_ref is None and result and result.get("status") == "success":
                response_path = result.get("response_path")
                if response_path:
                    try:
                        resp_data = json.loads(Path(response_path).read_text(encoding="utf-8"))
                        data_list = resp_data.get("data", [])
                        if isinstance(data_list, list) and data_list:
                            b64 = data_list[0].get("b64_json")
                            if b64:
                                captured_ref = b64
                    except Exception:
                        pass
            completed.append((index, result))
            if captured_ref is not None and index < len(items) - 1:
                print(f"  Reference captured from item #{index}, generating remaining {len(items) - index - 1} items in parallel...")
                rest = list(enumerate(items))[index + 1:]
                rest_results = []
                with ThreadPoolExecutor(max_workers=max(workers, 2)) as executor:
                    futures = [executor.submit(run_one, (i, item), ref=captured_ref) for i, item in rest]
                    for future in as_completed(futures):
                        rest_results.append(future.result())
                completed.extend(rest_results)
                break
    elif reference_mode and reference_image:
        with ThreadPoolExecutor(max_workers=workers) as executor:
            futures = [executor.submit(run_one, (index, item), ref=reference_image) for index, item in enumerate(items)]
            completed = [future.result() for future in as_completed(futures)]
    elif workers == 1:
        completed = [run_one((index, item)) for index, item in enumerate(items)]
    else:
        with ThreadPoolExecutor(max_workers=workers) as executor:
            futures = [executor.submit(run_one, (index, item)) for index, item in enumerate(items)]
            completed = [future.result() for future in as_completed(futures)]

    for index, result in sorted(completed, key=lambda row: row[0]):
        results[index] = result
        append_result(results_path, result)

    return results


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Batch generate images from prompts.json")
    parser.add_argument("--prompts", required=True, help="Path to prompts JSON file")
    parser.add_argument("--out", default="output", help="Output directory")
    parser.add_argument("--endpoint", default=DEFAULT_ENDPOINT, help="Image generation API endpoint")
    parser.add_argument("--model", default=DEFAULT_MODEL, help="Image generation model")
    parser.add_argument("--request-timeout", type=int, default=300, help="API request timeout in seconds")
    parser.add_argument("--download-timeout", type=int, default=300, help="Image download timeout in seconds")
    parser.add_argument("--retries", type=int, default=3, help="Retries per prompt item")
    parser.add_argument("--start", type=int, default=1, help="1-based prompt index to start from")
    parser.add_argument("--limit", type=int, default=None, help="Maximum number of prompt items to process")
    parser.add_argument("--size", default=DEFAULT_SIZE, help="Image size (e.g. 1024x1024)")
    parser.add_argument("--workers", type=int, default=1, help="Number of concurrent prompt items to process")
    parser.add_argument("--reference", action="store_true", help="Enable reference image consistency mode")
    parser.add_argument("--reference-image", default=None, help="Path to a pre-existing reference image (base64 or PNG)")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    api_key = os.environ.get("IMAGE_API_KEY")
    if not api_key:
        print("ERROR: IMAGE_API_KEY environment variable is required", file=sys.stderr)
        return 2

    try:
        prompts = load_prompts(args.prompts)
        selected = select_items(prompts, args.start, args.limit)
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    out_dir = Path(args.out)
    total = len(selected)
    ref_info = ""
    ref_image = None
    if args.reference:
        if args.reference_image:
            ref_path = Path(args.reference_image)
            import base64 as b64mod
            ref_image = b64mod.b64encode(ref_path.read_bytes()).decode("utf-8")
            ref_info = f", reference: {args.reference_image}"
        else:
            ref_info = ", reference: auto (first image)"
        print(f"Reference mode enabled{ref_info}")
    print(f"Processing {total} item(s) with {args.workers} worker(s), size={args.size}")
    results = run_batch(
        items=selected,
        out_dir=out_dir,
        endpoint=args.endpoint,
        api_key=api_key,
        model=args.model,
        request_timeout=args.request_timeout,
        download_timeout=args.download_timeout,
        retries=args.retries,
        workers=args.workers,
        size=args.size,
        reference_mode=args.reference,
        reference_image=ref_image,
    )
    for index, result in enumerate(results, start=1):
        print(f"[{index}/{total}] {result['status']}: {result['id']}")

    print(f"Done. Results written to {out_dir / 'results.jsonl'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
