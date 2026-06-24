/**
 * Vercel serverless: single-image generation, BYO key, IP rate-limited.
 *
 * Architecture:
 *   - User's OpenAI API key arrives in the X-OpenAI-Key header.
 *   - Nothing is stored server-side (no DB, no logs of key).
 *   - IP rate limit (10 req/IP/hour) backed by Upstash Redis REST API.
 *   - If Upstash env vars are missing the limiter "fails open" so the
 *     function still works in local-only / preview mode.
 */

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL ?? '';
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? '';
const RATE_LIMIT_PER_HOUR = 10;

interface GenerateBody {
  prompt?: string;
  size?: string;
}

interface RateResult {
  ok: boolean;
  remaining: number;
}

/** Vercel puts the real client IP first in X-Forwarded-For. */
function clientIp(headers: Headers): string {
  const xff = headers.get('x-forwarded-for') ?? '';
  return xff.split(',')[0].trim() || 'unknown';
}

/**
 * Hourly bucket — key includes the current hour-epoch so it resets
 * automatically. Falls open (allowed=true) if Upstash isn't configured;
 * that's fine for previews but production MUST set both env vars.
 */
async function rateLimitOk(ip: string): Promise<RateResult> {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) {
    return { ok: true, remaining: RATE_LIMIT_PER_HOUR };
  }
  const hour = Math.floor(Date.now() / 1000 / 3600);
  const bucket = `rl:${ip}:${hour}`;
  const auth = { Authorization: `Bearer ${UPSTASH_TOKEN}` };

  const r = await fetch(`${UPSTASH_URL}/incr/${bucket}`, { method: 'POST', headers: auth });
  const { result: n } = (await r.json()) as { result: number };

  // First hit gets a 1-hour TTL so the bucket key disappears later.
  if (n === 1) {
    await fetch(`${UPSTASH_URL}/expire/${bucket}/3600`, { method: 'POST', headers: auth });
  }
  return { ok: n <= RATE_LIMIT_PER_HOUR, remaining: Math.max(0, RATE_LIMIT_PER_HOUR - n) };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export const config = { runtime: 'edge' };

export default async function handler(req: Request): Promise<Response> {
  // CORS preflight — same-domain in production, but local `vercel dev`
  // with a split frontend hits this.
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, X-OpenAI-Key',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    });
  }
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  let body: GenerateBody;
  try {
    body = (await req.json()) as GenerateBody;
  } catch {
    return json(400, { error: 'invalid_json' });
  }

  const prompt = (body.prompt ?? '').trim();
  const size = body.size ?? '1024x1024';
  const userKey = (req.headers.get('x-openai-key') ?? '').trim();

  if (!prompt) return json(400, { error: 'missing_prompt' });
  if (!userKey.startsWith('sk-')) {
    return json(401, {
      error: 'missing_or_invalid_key',
      hint: 'Set OPENAI_API_KEY in the demo UI; nothing is stored server-side.',
    });
  }

  // Rate-limit check BEFORE we pay OpenAI. A burst from one IP should
  // fail cheaply, not after we've billed the user's key.
  const ip = clientIp(req.headers);
  const { ok, remaining } = await rateLimitOk(ip);
  if (!ok) {
    return json(429, {
      error: 'rate_limited',
      remaining: 0,
      hint: 'Demo allows 10 generations per IP per hour. Clone the repo for unlimited.',
    });
  }

  let upstream: Response;
  try {
    upstream = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'gpt-image-1', prompt, size, n: 1 }),
    });
  } catch (e) {
    return json(502, { error: 'upstream_unreachable', detail: String(e).slice(0, 200) });
  }

  if (!upstream.ok) {
    // Surface OpenAI's error body (truncated) so the user sees
    // "invalid key" / "billing problem" instead of a generic 500.
    const detail = (await upstream.text()).slice(0, 500);
    return json(upstream.status, { error: 'upstream_error', detail });
  }

  const data = (await upstream.json()) as { data?: Array<{ url?: string; b64_json?: string }> };
  return json(200, { image: data.data?.[0] ?? {}, rate_remaining: remaining });
}
