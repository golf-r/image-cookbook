"""Vercel serverless: single-image generation, BYO key, IP rate-limited.

Architecture:
  - User's OpenAI API key arrives in the X-OpenAI-Key header.
  - Nothing is stored server-side (no DB, no logs of key).
  - IP rate limit (10 req/IP/hour) backed by Upstash Redis REST API.
  - If Upstash env vars are missing the limiter "fails open" so the
    function still works in local-only / preview mode.
"""
import json
import os
import time
from http.server import BaseHTTPRequestHandler
from urllib import request as urlrequest, error as urlerror

UPSTASH_URL = os.environ.get("UPSTASH_REDIS_REST_URL", "")
UPSTASH_TOKEN = os.environ.get("UPSTASH_REDIS_REST_TOKEN", "")
RATE_LIMIT_PER_HOUR = 10


def _client_ip(headers) -> str:
    """Vercel puts the real client IP first in X-Forwarded-For."""
    xff = headers.get("x-forwarded-for", "")
    return xff.split(",")[0].strip() if xff else "unknown"


def _rate_limit_ok(ip: str) -> tuple[bool, int]:
    """Returns (allowed, remaining).

    Hourly bucket — key includes the current hour-epoch so it resets
    automatically. Falls open (allowed=True) if Upstash isn't configured;
    that's fine for local `vercel dev` but the prod env MUST set both
    env vars (validated at deploy time, see README).
    """
    if not UPSTASH_URL or not UPSTASH_TOKEN:
        return True, RATE_LIMIT_PER_HOUR
    bucket = f"rl:{ip}:{int(time.time()) // 3600}"
    req = urlrequest.Request(
        f"{UPSTASH_URL}/incr/{bucket}",
        headers={"Authorization": f"Bearer {UPSTASH_TOKEN}"},
        method="POST",
    )
    with urlrequest.urlopen(req, timeout=2) as r:
        n = json.loads(r.read())["result"]
    # First hit gets a 1-hour TTL so the bucket key disappears later.
    if n == 1:
        urlrequest.urlopen(
            urlrequest.Request(
                f"{UPSTASH_URL}/expire/{bucket}/3600",
                headers={"Authorization": f"Bearer {UPSTASH_TOKEN}"},
                method="POST",
            ),
            timeout=2,
        )
    return n <= RATE_LIMIT_PER_HOUR, max(0, RATE_LIMIT_PER_HOUR - n)


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        """CORS preflight — the demo runs on the same Vercel domain so this
        is rarely hit, but local `vercel dev` + a separate dev frontend
        will need it."""
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-OpenAI-Key")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.end_headers()

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))))
        except Exception:
            return self._send(400, {"error": "invalid_json"})

        prompt = (body.get("prompt") or "").strip()
        size = body.get("size", "1024x1024")
        user_key = (self.headers.get("x-openai-key") or "").strip()

        if not prompt:
            return self._send(400, {"error": "missing_prompt"})
        if not user_key.startswith("sk-"):
            return self._send(401, {"error": "missing_or_invalid_key",
                                    "hint": "Set OPENAI_API_KEY in the demo UI; nothing is stored server-side."})

        # Rate-limit check BEFORE we pay OpenAI. A burst from one IP
        # should fail cheaply, not after we've billed the user's key.
        ip = _client_ip(self.headers)
        ok, remaining = _rate_limit_ok(ip)
        if not ok:
            return self._send(429, {"error": "rate_limited", "remaining": 0,
                                    "hint": "Demo allows 10 generations per IP per hour. Clone the repo for unlimited."})

        payload = {"model": "gpt-image-1", "prompt": prompt, "size": size, "n": 1}
        try:
            req = urlrequest.Request(
                "https://api.openai.com/v1/images/generations",
                data=json.dumps(payload).encode(),
                headers={"Authorization": f"Bearer {user_key}",
                         "Content-Type": "application/json"},
                method="POST",
            )
            with urlrequest.urlopen(req, timeout=55) as r:
                upstream = json.loads(r.read())
        except urlerror.HTTPError as e:
            # Surface OpenAI's error body (truncated) so the user sees
            # "invalid key" / "billing problem" instead of a generic 500.
            return self._send(e.code, {"error": "upstream_error",
                                       "detail": e.read().decode("utf-8", "replace")[:500]})
        except Exception as e:
            return self._send(502, {"error": "upstream_unreachable", "detail": str(e)[:200]})

        return self._send(200, {"image": upstream.get("data", [{}])[0],
                                "rate_remaining": remaining})

    def _send(self, code, body):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())
