import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,
  poweredByHeader: false,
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
