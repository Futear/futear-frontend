import bundleAnalyzer from "@next/bundle-analyzer";

import { assertVercelPreviewEnv } from "./lib/vercelPreviewEnv.mjs";

/* C2D: en Vercel Preview el build aborta si falta alguna
   variable publica de workers o si alguna apunta a un
   worker de produccion. Local y produccion no se validan
   (comportamiento previo intacto). */
assertVercelPreviewEnv({
  vercelEnv:
    process.env.VERCEL_ENV ?? process.env.NEXT_PUBLIC_VERCEL_ENV,
  playerSearchUrl: process.env.NEXT_PUBLIC_PLAYER_SEARCH_WORKER_URL,
  datasetUrl: process.env.NEXT_PUBLIC_DATASET_WORKER_URL,
  contentUrl: process.env.NEXT_PUBLIC_CONTENT_WORKER_URL,
  contentBatchProxyUrl: process.env.NEXT_PUBLIC_CONTENT_BATCH_PROXY_URL,
});

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  experimental: {
    optimizePackageImports: ["lucide-react", "react-icons"],
  },

  compress: true,
  poweredByHeader: false,

  productionBrowserSourceMaps: false,
};

export default withBundleAnalyzer(nextConfig);
