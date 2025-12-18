import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const srcSvgPath = path.join(ROOT, "assets", "icon.svg");
const outDir = path.join(ROOT, "public", "icons");
const sizes = [16, 32, 48, 128];

const svg = await fs.readFile(srcSvgPath, "utf8");
await fs.mkdir(outDir, { recursive: true });

for (const size of sizes) {
  const outPath = path.join(outDir, `icon${size}.png`);
  await sharp(Buffer.from(svg), { density: 1024 })
    .resize(size, size, { kernel: sharp.kernel.lanczos3 })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
  // eslint-disable-next-line no-console
  console.log(`Wrote ${path.relative(ROOT, outPath)}`);
}

