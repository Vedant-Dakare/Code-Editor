import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  images:{
    remotePatterns: ["avatars.githubusercontent.com", "lh3.googleusercontent.com"].map(hostname => ({
      protocol: "https" as const, hostname, pathname: "/**",
    }))
  },
  async headers() {
    return [
      {
        // Apply to all routes
        source: '/:path*',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'require-corp',
          },
        ],
      },
    ];
  },
  reactStrictMode: false,
};

export default nextConfig;
