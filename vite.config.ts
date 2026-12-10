import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

/** Vite's SPA fallback serves index.html for unknown types like .fbx. Mixamo files must be raw bytes. */
function servePublicFbx(): Plugin {
  const handle =
    (root: string) =>
    (req: { url?: string }, res: import("node:http").ServerResponse, next: () => void) => {
      const raw = req.url?.split("?")[0] ?? "";
      if (!raw.toLowerCase().endsWith(".fbx")) return next();
      const rel = decodeURIComponent(raw.replace(/^\/+/, ""));
      const publicRoot = path.resolve(root, "public");
      const file = path.resolve(publicRoot, rel);
      const within = path.relative(publicRoot, file);
      if (within.startsWith("..") || path.isAbsolute(within)) return next();
      if (!fs.existsSync(file)) return next();
      const stat = fs.statSync(file);
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Length", String(stat.size));
      fs.createReadStream(file).pipe(res);
    };

  return {
    name: "serve-public-fbx",
    configureServer(server) {
      server.middlewares.use(handle(server.config.root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle(server.config.root));
    },
  };
}

export default defineConfig({
  base: process.env.GITHUB_PAGES ? "/dodgers-baseball/" : "/",
  assetsInclude: ["**/*.fbx"],
  plugins: [servePublicFbx()],
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    watch: {
      ignored: ["**/public/models/**"],
      awaitWriteFinish: {
        stabilityThreshold: 300,
        pollInterval: 100,
      },
    },
  },
  test: {
    environment: "jsdom",
  },
  build: {
    sourcemap: true,
    assetsInlineLimit: 0,
  },
});
