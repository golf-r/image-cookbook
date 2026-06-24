/**
 * Demo-mode API client for the Vercel BYO-key deployment.
 *
 * The OpenAI key never leaves the browser — it ships in the
 * X-OpenAI-Key header on each POST. The Vercel serverless function
 * (`api/generate.py`) forwards it to OpenAI and discards it.
 *
 * For the local full-stack flow (FastAPI + WebSocket), use
 * `tasks.ts` instead. This module is demo-only.
 */

export interface DemoGenerateResult {
  image: { url?: string; b64_json?: string };
  rate_remaining: number;
}

export class DemoApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public hint?: string,
  ) {
    super(hint || code);
    this.name = 'DemoApiError';
  }
}

export async function demoGenerate(
  prompt: string,
  size: string,
  apiKey: string,
): Promise<DemoGenerateResult> {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-OpenAI-Key': apiKey,
    },
    body: JSON.stringify({ prompt, size }),
  });

  if (!res.ok) {
    let body: { error?: string; hint?: string } = {};
    try {
      body = await res.json();
    } catch {
      /* non-JSON error body — fall through with empty body */
    }
    throw new DemoApiError(res.status, body.error || 'unknown', body.hint);
  }

  return (await res.json()) as DemoGenerateResult;
}
