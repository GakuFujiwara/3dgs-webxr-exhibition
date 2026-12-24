import os from "node:os";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig, type Plugin } from "vite";

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === "IPv4" && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function questBannerPlugin(useHttps: boolean): Plugin {
  return {
    name: "quest-connection-banner",
    configureServer(server) {
      server.httpServer?.once("listening", () => {
        const addr = server.httpServer?.address();
        const port = typeof addr === "object" && addr ? addr.port : 5173;
        const proto = useHttps ? "https" : "http";
        const ips = getLanAddresses();
        setTimeout(() => {
          console.log("\n=== Meta Quest 3 WebXR 接続先 ===");
          if (useHttps) {
            for (const ip of ips) {
              console.log(`  Quest 3 (Wi-Fi): ${proto}://${ip}:${port}/`);
            }
            console.log(`  Quest 3 展示モード: ${proto}://${ips[0] ?? "localhost"}:${port}/?exhibition=1`);
          } else {
            console.log(`  Quest 3 (USB adb reverse): http://localhost:${port}/`);
          }
          console.log(`  PC WebXR エミュレータ: ${proto}://localhost:${port}/?emulate=1`);
          console.log("=================================\n");
        }, 100);
      });
    },
  };
}

export default defineConfig(() => {
  const useHttps = process.env.VITE_DISABLE_HTTPS !== "1";

  return {
    base: "./",
    plugins: [
      ...(useHttps ? [basicSsl()] : []),
      questBannerPlugin(useHttps),
    ],
    assetsInclude: ["**/*.spz", "**/*.sog", "**/*.ply", "**/*.splat", "**/*.ksplat", "**/*.rad"],
    optimizeDeps: {
      exclude: ["@sparkjsdev/spark"],
    },
    server: {
      host: true,
      port: 5173,
      strictPort: false,
    },
    preview: {
      host: true,
      port: 4173,
    },
    build: {
      target: "es2022",
      sourcemap: false,
      minify: "esbuild" as const,
      rollupOptions: {
        output: {
          manualChunks: {
            three: ["three"],
            spark: ["@sparkjsdev/spark"],
          },
        },
      },
    },
  };
});
