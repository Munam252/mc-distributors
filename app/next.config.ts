import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Pin Turbopack to this directory so it stops trying to use the parent folder
  // as the workspace root (which was triggering the "multiple lockfiles" warning).
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Puppeteer is server-only; tell Next not to bundle it into the route chunks.
  // This dramatically reduces server-component compile time.
  serverExternalPackages: ["puppeteer", "puppeteer-core"],
};

export default nextConfig;
