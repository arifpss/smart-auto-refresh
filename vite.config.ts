import fs from "node:fs";
import path from "node:path";
import { defineConfig, type PluginOption } from "vite";

function copyStaticFiles(): PluginOption {
  return {
    name: "copy-static-files",
    apply: "build",
    closeBundle() {
      const distDir = path.resolve(process.cwd(), "dist");
      fs.mkdirSync(distDir, { recursive: true });
      fs.copyFileSync(path.resolve(process.cwd(), "manifest.json"), path.join(distDir, "manifest.json"));

      const soundsSrc = path.resolve(process.cwd(), "assets", "sounds", "alert.wav");
      const soundsDestDir = path.join(distDir, "assets", "sounds");
      if (fs.existsSync(soundsSrc)) {
        fs.mkdirSync(soundsDestDir, { recursive: true });
        fs.copyFileSync(soundsSrc, path.join(soundsDestDir, "alert.wav"));
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [copyStaticFiles()],
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    target: "chrome114",
    rollupOptions: {
      input: {
        popup: path.resolve(__dirname, "src/popup/popup.html"),
        options: path.resolve(__dirname, "src/options/options.html"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name].js",
        assetFileNames: "[name][extname]",
      },
    },
  },
});
