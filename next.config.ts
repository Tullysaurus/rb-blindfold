import type { NextConfig } from "next";

// The app runs entirely in the browser (localStorage, no server code), so it is
// exported as static files and served from Cloudflare as static assets.
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
