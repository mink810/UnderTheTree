import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 관리자 웹은 검색 노출이 필요 없다.
  poweredByHeader: false,
  // 저장소 루트에도 package-lock.json(앱)이 있어 루트 자동 감지가 상위로 잡히므로 admin/ 으로 고정.
  turbopack: { root: path.join(__dirname) },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
