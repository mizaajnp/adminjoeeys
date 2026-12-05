// Deterministic web derivatives of the original artwork in asset/.
// Run with: node scripts/prepare-brand-assets.cjs
// Uses the codecs already bundled with this project's Next.js dependency.
const fs = require("node:fs/promises");
const path = require("node:path");
const { decodeBuffer, resize, encodeWebp, encodePng } = require("next/dist/server/lib/squoosh/impl");

const root = path.resolve(__dirname, "..");

function trimTransparentCanvas(image) {
  const { width, height } = image;
  const data = image.data;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < left) throw new Error("Artwork is completely transparent.");

  // Keep a little breathing room around all visible pixels.
  left = Math.max(0, left - 12);
  top = Math.max(0, top - 12);
  right = Math.min(width - 1, right + 12);
  bottom = Math.min(height - 1, bottom + 12);
  const croppedWidth = right - left + 1;
  const croppedHeight = bottom - top + 1;
  const cropped = Buffer.alloc(croppedWidth * croppedHeight * 4);
  for (let row = 0; row < croppedHeight; row++) {
    const start = ((top + row) * width + left) * 4;
    data.copy(cropped, row * croppedWidth * 4, start, start + croppedWidth * 4);
  }
  return { data: cropped, width: croppedWidth, height: croppedHeight };
}

async function writeImage(relativePath, image, format = "webp") {
  const output = format === "png"
    ? await encodePng(image)
    : await encodeWebp(image, { quality: 94 });
  const destination = path.join(root, relativePath);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, output);
  console.log(JSON.stringify({ file: relativePath, width: image.width, height: image.height, bytes: output.length }));
}

async function main() {
  for (const [source, destination, targetWidth] of [
    ["horizontal logo.png", "logo-horizontal.webp", 1400],
    ["vertikal logo.png", "logo-vertical.webp", 900],
  ]) {
    const original = await decodeBuffer(await fs.readFile(path.join(root, "asset", source)));
    const cropped = trimTransparentCanvas(original);
    const scaled = await resize({ image: cropped, width: targetWidth });
    await writeImage(`public/brand/${destination}`, scaled);
  }

  const icon = await decodeBuffer(await fs.readFile(path.join(root, "asset", "icon1x1.png")));
  await writeImage("public/brand/icon.webp", await resize({ image: icon, width: 512 }));
  await writeImage("src/app/icon.png", await resize({ image: icon, width: 64 }), "png");
  await writeImage("src/app/apple-icon.png", await resize({ image: icon, width: 180 }), "png");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
