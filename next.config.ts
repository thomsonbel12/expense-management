import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // restore uploads a backup file of up to 5 MB through a server action
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
