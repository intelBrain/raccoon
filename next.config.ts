import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/hero/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
    },
    {
      source: "/raccoon-logo.webp",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
    },
    {
      source: "/raccoon-logo-on-dark.webp",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
    },
    {
      source: "/raccoon-logo-footer.webp",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
    },
  ],
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas", "exceljs", "pdfkit"],
  outputFileTracingIncludes: {
    "/api/profile/seeker/resume": [
      "./node_modules/@napi-rs/canvas/**/*",
      "./node_modules/@napi-rs/canvas-linux-*-gnu/**/*",
      "./node_modules/pdf-parse/dist/worker/**/*",
    ],
    "/api/reports/[scope]": [
      "./src/lib/reports/fonts/**/*",
      "./node_modules/pdfkit/js/data/**/*",
    ],
  },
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
