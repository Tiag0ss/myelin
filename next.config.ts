import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    // TypeScript is checked separately, server code has its own tsconfig
    ignoreBuildErrors: true,
  },
  transpilePackages: ["@tiag0ss/tsui"],
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
