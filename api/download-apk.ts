export const config = { runtime: 'edge' };

const DEFAULT_UPSTREAM_APK_URL =
  'https://github.com/Arjunking01/allrounderhelper/releases/latest/download/ALLROUNDER-HELPER.apk';

/**
 * Same-origin proxy for ALLROUNDER-HELPER.apk.
 *
 * - Keeps downloads strictly on https://allrounderhelper.vercel.app/api/download-apk
 *   so users are NEVER redirected to github.com and no GitHub username/repos are exposed.
 * - Supports private GitHub repositories if `GITHUB_APK_TOKEN` is configured in Vercel.
 * - Supports `HEAD` so the frontend can verify APK availability before offering APK download
 *   (falling back cleanly to PWA install instead of ever showing a 404 page).
 */
export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 });
  }

  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const upstreamUrl = env.ANDROID_APK_UPSTREAM_URL?.trim() || DEFAULT_UPSTREAM_APK_URL;
  const token = env.GITHUB_APK_TOKEN?.trim();

  const headers: Record<string, string> = {
    'User-Agent': 'ALLROUNDER-HELPER-APK-Proxy/1.0',
    Accept: 'application/octet-stream, application/vnd.android.package-archive, */*',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers,
      redirect: 'follow',
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(22_000) : undefined,
    });

    if (!upstream.ok) {
      return new Response('APK build not published yet.', {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      return new Response('APK build not available.', {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const responseHeaders = new Headers({
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="ALLROUNDER-HELPER.apk"',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      responseHeaders.set('Content-Length', contentLength);
    }

    return new Response(req.method === 'HEAD' ? null : upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch {
    return new Response('Could not fetch APK right now.', {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
