export const config = { runtime: 'edge' };

/**
 * Lightweight Edge health-check endpoint (`GET /api/health`) for uptime monitors
 * and post-deployment verification. Performs zero upstream calls and costs zero quota.
 */
export default function handler(req: Request): Response {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed.' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      service: 'allrounder-helper',
      runtime: 'edge',
      timestamp: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}
