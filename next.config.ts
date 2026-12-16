import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // restore uploads a backup file of up to 4 MB through a server action; Vercel caps bodies at 4.5 MB
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
};

export default nextConfig;
