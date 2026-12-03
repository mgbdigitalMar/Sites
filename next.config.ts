import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Permite subir adjuntos de hasta 25 MB mediante Server Actions
    serverActions: { bodySizeLimit: "25mb" },
  },
};

export default nextConfig;
