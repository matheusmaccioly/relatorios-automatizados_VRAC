import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  assetPrefix: "/vrac-static",
  serverExternalPackages: ["mssql", "pdfkit", "@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/vrac/api/relatorios/*": [
      "./.pdf-worker/**/*.js",
      "./node_modules/server-only/empty.js",
      "./node_modules/server-only/package.json",
    ],
  },
  poweredByHeader: false,
};

export default config;
