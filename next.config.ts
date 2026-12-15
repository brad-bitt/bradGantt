import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La version du site, gravée dans le JavaScript au build : l'appli restée ouverte la compare à
  // celle que sert le serveur (`/api/version`) pour proposer la mise à jour après une mise en prod.
  env: {
    NEXT_PUBLIC_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev',
  },
  // pptxgenjs (l'export PowerPoint) cite `node:fs` et `node:https` pour Node ; son champ
  // `browser` les écarte, mais webpack refuse le préfixe `node:` avant d'y regarder. Côté
  // navigateur, on retire le préfixe et on déclare ces modules absents.
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:(fs|https)$/, (r: { request: string }) => {
        r.request = r.request.replace(/^node:/, '')
      }))
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, https: false }
    }
    return config
  },
};

export default nextConfig;
