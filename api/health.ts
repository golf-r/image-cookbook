/** Vercel serverless: liveness probe for the deployed demo. */

export const config = { runtime: 'edge' };

export default function handler(): Response {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
