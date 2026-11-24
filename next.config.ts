import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/aida-public/**",
      },
    ],
  },
  async headers() {
    const privateNoStore = [{ key: "Cache-Control", value: "private, no-store, max-age=0" }];
    return [
      { source: "/wedding-invitation/:path*", headers: privateNoStore },
      { source: "/wedding-admin-invitation/:path*", headers: privateNoStore },
      { source: "/reset-password/:path*", headers: privateNoStore },
      { source: "/api/v1/guest/invitation/:path*", headers: privateNoStore },
    ];
  },
};

export default nextConfig;
