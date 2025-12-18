import fs from "node:fs";
import path from "node:path";
import { build } from "vite";

const ROOT = process.cwd();
const watch = process.argv.includes("--watch");

const distDir = path.join(ROOT, "dist");

function removeAppleDouble(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.name.startsWith("._")) {
      fs.rmSync(fullPath, { force: true, recursive: true });
      continue;
    }
    if (entry.isDirectory()) {
      removeAppleDouble(fullPath);
    }
  }
}

function copyStatic() {
  fs.mkdirSync(distDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, "manifest.json"), path.join(distDir, "manifest.json"));

  const popupBuilt = path.join(distDir, "src", "popup", "popup.html");
  const optionsBuilt = path.join(distDir, "src", "options", "options.html");
  const homeBuilt = path.join(distDir, "src", "home", "home.html");
  if (fs.existsSync(popupBuilt)) {
    const html = fs.readFileSync(popupBuilt, "utf8");
    fs.writeFileSync(path.join(distDir, "popup.html"), html.replaceAll("\"../../", "\"./"));
  }
  if (fs.existsSync(optionsBuilt)) {
    const html = fs.readFileSync(optionsBuilt, "utf8");
    fs.writeFileSync(path.join(distDir, "options.html"), html.replaceAll("\"../../", "\"./"));
  }
  if (fs.existsSync(homeBuilt)) {
    const html = fs.readFileSync(homeBuilt, "utf8");
    fs.writeFileSync(path.join(distDir, "home.html"), html.replaceAll("\"../../", "\"./"));
  }

  const srcDir = path.join(distDir, "src");
  if (fs.existsSync(srcDir)) {
    fs.rmSync(srcDir, { recursive: true, force: true });
  }

  const soundsSrc = path.join(ROOT, "assets", "sounds", "alert.wav");
  const soundsDestDir = path.join(distDir, "assets", "sounds");
  if (fs.existsSync(soundsSrc)) {
    fs.mkdirSync(soundsDestDir, { recursive: true });
    fs.copyFileSync(soundsSrc, path.join(soundsDestDir, "alert.wav"));
  }
}

const uiBuild = {
  configFile: false,
  base: "./",
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    target: "chrome114",
    watch: watch ? {} : null,
    rollupOptions: {
      input: {
        popup: path.join(ROOT, "src", "popup", "popup.html"),
        options: path.join(ROOT, "src", "options", "options.html"),
        home: path.join(ROOT, "src", "home", "home.html"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name].js",
        assetFileNames: "[name][extname]",
      },
    },
  },
};

const swBuild = {
  configFile: false,
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: false,
    target: "chrome114",
    watch: watch ? {} : null,
    lib: {
      entry: path.join(ROOT, "src", "background", "serviceWorker.ts"),
      formats: ["es"],
      fileName: () => "serviceWorker.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
};

const contentBuild = {
  configFile: false,
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: false,
    target: "chrome114",
    watch: watch ? {} : null,
    lib: {
      entry: path.join(ROOT, "src", "content", "contentScript.ts"),
      formats: ["iife"],
      name: "SmartAutoRefreshContentScript",
      fileName: () => "contentScript.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
};

const uiWatcher = await build(uiBuild);
const swWatcher = await build(swBuild);
const contentWatcher = await build(contentBuild);

copyStatic();
removeAppleDouble(distDir);

if (watch) {
  // eslint-disable-next-line no-console
  console.log("Watching…");
  // Keep the process alive for Rollup watchers.
  void uiWatcher;
  void swWatcher;
  void contentWatcher;
}
