const origin = process.env.VRAC_ZONE_ORIGIN;
if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(origin ?? "")) {
  throw new Error("Informe a origem local da zona VRAC.");
}

export default {
  agentRules: false,
  async rewrites() {
    return {
      beforeFiles: ["/vrac", "/vrac/:path+", "/vrac-static/:path+"]
        .map((source) => ({ source, destination: origin + source })),
      afterFiles: [],
      fallback: [],
    };
  },
};
