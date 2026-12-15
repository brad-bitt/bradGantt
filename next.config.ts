import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La version du site, gravée dans le JavaScript au build : l'appli restée ouverte la compare à
  // celle que sert le serveur (`/api/version`) pour proposer la mise à jour après une mise en prod.
  env: {
    NEXT_PUBLIC_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev',
  },
};

export default nextConfig;
