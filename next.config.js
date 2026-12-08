/** @type {import('next').NextConfig} */
const nextConfig = {
  // Área interna do corretor: fora dos buscadores.
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/corretor/:path*", headers: noindex },
      { source: "/api/corretor/:path*", headers: noindex },
      {
        source: "/corretor-sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
  images: {
    remotePatterns: [
      // Fotos de imóveis (Supabase Storage) — usado pelos cards do Radar de
      // compatibilidade (components/admin/FotoCardRadar.tsx) com next/image.
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      // Miniaturas de vídeo do YouTube (lib/utils/youtube.ts).
      {
        protocol: "https",
        hostname: "img.youtube.com",
        pathname: "/vi/**",
      },
    ],
  },
};

module.exports = nextConfig;
