import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Desactivado intencionadamente: la vista de grupo (/grupos/[groupName]) y los
  // endpoints dinámicos (/api/health, SSE) dependen de estado en vivo de MongoDB y
  // requieren HTTP 404 real con notFound() antes del streaming y export const dynamic.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
