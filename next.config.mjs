/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Generated gacha portraits live under backend/priv/gacha/media and are
  // served through the /gacha/characters/:id/portrait API route (mirrors the
  // Phoenix GachaController.portrait action). We allow remote patterns in case
  // images are later moved to a CDN / Backblaze B2 bucket (B2_PUBLIC_URL).
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  // The Elixir app exposed a JSON API under /api/*; we keep the same surface
  // via app/api route handlers, so no rewrites are required by default.
  async headers() {
    return [
      {
        // Security headers mirroring AvatarBackendWeb.Plugs.SecurityHeaders.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
