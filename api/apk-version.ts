export const config = { runtime: 'edge' };

const DEFAULT_RELEASE_API_URL =
  'https://api.github.com/repos/Arjunking01/allrounderhelper/releases/tags/latest-apk';

/**
 * Returns the latest published Android APK version metadata without exposing
 * any GitHub repository URLs or usernames to the client.
 *
 * Reads `<!-- AR_VERSION_CODE:<N> -->` from the GitHub Release body (or falls
 * back to parsing `1.0.<N>`), enabling the installed Android app to detect and
 * self-update in-place automatically with zero manual version-code bumps.
 */
export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 });
  }

  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const apiUrl = env.ANDROID_APK_RELEASE_API_URL?.trim() || DEFAULT_RELEASE_API_URL;
  const token = env.GITHUB_APK_TOKEN?.trim();

  const headers: Record<string, string> = {
    'User-Agent': 'ALLROUNDER-HELPER-Version-Check/1.0',
    Accept: 'application/vnd.github+json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const upstream = await fetch(apiUrl, {
      method: 'GET',
      headers,
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(10_000) : undefined,
    });

    if (!upstream.ok) {
      return new Response(JSON.stringify({ versionCode: 0, versionName: null, apkUrl: '/api/download-apk' }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, max-age=0',
        },
      });
    }

    const data = (await upstream.json()) as {
      body?: string;
      published_at?: string;
      assets?: Array<{ name?: string; size?: number; updated_at?: string }>;
    };

    const bodyText = typeof data.body === 'string' ? data.body : '';
    const markerMatch = bodyText.match(/AR_VERSION_CODE:(\d+)/);
    const versionCode = markerMatch ? Number.parseInt(markerMatch[1], 10) : 0;
    const apkAsset = Array.isArray(data.assets)
      ? data.assets.find((a) => typeof a?.name === 'string' && a.name.endsWith('.apk'))
      : undefined;

    return new Response(
      JSON.stringify({
        versionCode: Number.isFinite(versionCode) ? versionCode : 0,
        versionName: versionCode > 0 ? `1.0.${versionCode}` : null,
        apkUrl: '/api/download-apk',
        updatedAt: apkAsset?.updated_at || data.published_at || null,
        sizeBytes: typeof apkAsset?.size === 'number' ? apkAsset.size : null,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch {
    return new Response(JSON.stringify({ versionCode: 0, versionName: null, apkUrl: '/api/download-apk' }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  }
}
