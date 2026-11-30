import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  assetPrefix: "/vrac-static",
  serverExternalPackages: ["mssql", "pdfkit", "@resvg/resvg-js"],
  poweredByHeader: false,
};

export default config;
