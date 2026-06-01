/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Next.js file-based OG image route. Served at `/opengraph-image` and
 * consumed by the Metadata API. Renders a 1200x630 dark card with the
 * galx.ai wordmark, tagline, and a stylized bolt mark — pure JSX + the
 * built-in `ImageResponse` from `next/og`, no binary asset to commit.
 */

import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'galx.ai — AI Avatar Forge Studio';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background:
            'linear-gradient(135deg, #020617 0%, #0f172a 55%, #111827 100%)',
          color: '#f8fafc',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          position: 'relative',
        }}
      >
        {/* Bolt mark */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              background: '#0f172a',
              border: '2px solid rgba(0,229,155,0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="42"
              height="42"
              fill="#00e59b"
            >
              <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z" />
            </svg>
          </div>
          <div
            style={{
              fontSize: 44,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              display: 'flex',
            }}
          >
            galx<span style={{ color: '#00e59b' }}>/</span>art
          </div>
        </div>

        {/* Headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
            maxWidth: 900,
          }}
        >
          <div
            style={{
              fontSize: 78,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              display: 'flex',
            }}
          >
            AI Avatar Forge
          </div>
          <div
            style={{
              fontSize: 32,
              color: '#cbd5e1',
              lineHeight: 1.3,
              display: 'flex',
            }}
          >
            Design unique characters. Remix the community. Ship avatars in
            seconds.
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 22,
            color: '#94a3b8',
          }}
        >
          <div style={{ display: 'flex' }}>galx.ai</div>
          <div
            style={{
              display: 'flex',
              gap: 8,
              padding: '10px 18px',
              borderRadius: 999,
              background: 'rgba(0,229,155,0.12)',
              border: '1px solid rgba(0,229,155,0.4)',
              color: '#00e59b',
              fontSize: 20,
              fontWeight: 600,
            }}
          >
            Powered by Cloudflare Workers AI
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
