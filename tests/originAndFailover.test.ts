import { describe, it, expect } from 'vitest';
import { verifySameOrigin } from '../api/_shared';

describe('verifySameOrigin', () => {
  it('allows same-origin, Vercel previews, Android WebView null/file origins, and omits Origin', () => {
    expect(verifySameOrigin(new Request('https://allrounderhelper.vercel.app/api/ai/cerebras', { method: 'POST' }))).toEqual({ ok: true });
    expect(
      verifySameOrigin(
        new Request('https://allrounderhelper.vercel.app/api/ai/cerebras', {
          method: 'POST',
          headers: { origin: 'null' },
        })
      )
    ).toEqual({ ok: true });
    expect(
      verifySameOrigin(
        new Request('https://allrounderhelper.vercel.app/api/ai/cerebras', {
          method: 'POST',
          headers: { origin: 'https://allrounderhelper-git-main.vercel.app' },
        })
      )
    ).toEqual({ ok: true });
    expect(
      verifySameOrigin(
        new Request('https://allrounderhelper.vercel.app/api/ai/cerebras', {
          method: 'POST',
          headers: { origin: 'https://appassets.androidplatform.net' },
        })
      )
    ).toEqual({ ok: true });
  });

  it('blocks cross-site and foreign browser origins', () => {
    const res1 = verifySameOrigin(
      new Request('https://allrounderhelper.vercel.app/api/ai/cerebras', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' },
      })
    );
    expect(res1.ok).toBe(false);

    const res2 = verifySameOrigin(
      new Request('https://allrounderhelper.vercel.app/api/ai/cerebras', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
      })
    );
    expect(res2.ok).toBe(false);
  });
});
