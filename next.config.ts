import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // In development, phones on the Wi-Fi (and 127.0.0.1) open the app by IP; Next blocks
  // its dev resources from other origins unless they are listed, and the page then never starts.
  allowedDevOrigins: ["127.0.0.1", "192.168.*.*", "10.*.*.*", "172.16.*.*"],
};

export default nextConfig;
