import type { NextConfig } from "next";

// one id per deploy: names the service worker's cache (public/sw.js)
const buildId = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || `local-${Date.now()}`;

const nextConfig: NextConfig = {
  devIndicators: false,
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  // restore uploads a backup file of up to 4 MB through a server action; Vercel caps bodies at 4.5 MB
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
};

export default nextConfig;
