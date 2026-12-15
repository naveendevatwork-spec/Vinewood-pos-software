const fs = require('fs');
const path = require('path');
const { PNG } = require('../client/node_modules/pngjs');

const USER_LOGO_PATH = 'C:/Users/navee/.gemini/antigravity/brain/81c379d7-ffd3-4072-be5d-21f53b1d7ecb/.user_uploaded/media_1795018951775_b36c00ed.png';

function resizePng(srcPng, targetWidth, targetHeight) {
  const dstPng = new PNG({ width: targetWidth, height: targetHeight });
  const xRatio = srcPng.width / targetWidth;
  const yRatio = srcPng.height / targetHeight;

  for (let y = 0; y < targetHeight; y++) {
    const srcYStart = Math.floor(y * yRatio);
    const srcYEnd = Math.min(Math.ceil((y + 1) * yRatio), srcPng.height);

    for (let x = 0; x < targetWidth; x++) {
      const srcXStart = Math.floor(x * xRatio);
      const srcXEnd = Math.min(Math.ceil((x + 1) * xRatio), srcPng.width);

      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, count = 0;

      for (let sy = srcYStart; sy < srcYEnd; sy++) {
        for (let sx = srcXStart; sx < srcXEnd; sx++) {
          const sIdx = (srcPng.width * sy + sx) << 2;
          const alpha = srcPng.data[sIdx + 3] / 255;
          rSum += srcPng.data[sIdx] * alpha;
          gSum += srcPng.data[sIdx + 1] * alpha;
          bSum += srcPng.data[sIdx + 2] * alpha;
          aSum += srcPng.data[sIdx + 3];
          count++;
        }
      }

      const dIdx = (targetWidth * y + x) << 2;
      if (count > 0 && aSum > 0) {
        const avgAlpha = aSum / count;
        const norm = aSum / 255;
        dstPng.data[dIdx] = Math.round(rSum / norm);
        dstPng.data[dIdx + 1] = Math.round(gSum / norm);
        dstPng.data[dIdx + 2] = Math.round(bSum / norm);
        dstPng.data[dIdx + 3] = Math.round(avgAlpha);
      } else {
        dstPng.data[dIdx] = 0;
        dstPng.data[dIdx + 1] = 0;
        dstPng.data[dIdx + 2] = 0;
        dstPng.data[dIdx + 3] = 0;
      }
    }
  }

  return dstPng;
}

function buildMultiResIco(frames) {
  // frames is array of { width, height, pngBuffer }
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // 1 = icon
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let currentOffset = 6 + count * 16;

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(frame.width >= 256 ? 0 : frame.width, 0);
    entry.writeUInt8(frame.height >= 256 ? 0 : frame.height, 1);
    entry.writeUInt8(0, 2); // color count 0
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(frame.pngBuffer.length, 8); // size
    entry.writeUInt32LE(currentOffset, 12); // offset
    dirEntries.push(entry);
    currentOffset += frame.pngBuffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map(f => f.pngBuffer)]);
}

function processLogo() {
  if (!fs.existsSync(USER_LOGO_PATH)) {
    throw new Error(`User logo file not found at ${USER_LOGO_PATH}`);
  }

  const rawBuffer = fs.readFileSync(USER_LOGO_PATH);
  const srcPng = PNG.sync.read(rawBuffer);
  console.log(`[LOGO] Loaded original logo: ${srcPng.width}x${srcPng.height}`);

  const buildDir = path.resolve(__dirname, '../build');
  const clientPublicDir = path.resolve(__dirname, '../client/public');
  if (!fs.existsSync(buildDir)) fs.mkdirSync(buildDir, { recursive: true });
  if (!fs.existsSync(clientPublicDir)) fs.mkdirSync(clientPublicDir, { recursive: true });

  // Save 1024x1024 original as build/icon.png
  fs.writeFileSync(path.join(buildDir, 'icon.png'), rawBuffer);
  fs.writeFileSync(path.join(clientPublicDir, 'logo.png'), rawBuffer);

  // Generate icon resolutions for Windows
  const sizes = [256, 128, 64, 48, 32, 16];
  const frames = [];

  for (const s of sizes) {
    const resized = resizePng(srcPng, s, s);
    const pngBuf = PNG.sync.write(resized);
    frames.push({ width: s, height: s, pngBuffer: pngBuf });
    console.log(`[LOGO] Generated frame ${s}x${s} (${pngBuf.length} bytes)`);
  }

  const icoBuffer = buildMultiResIco(frames);
  const icoPath = path.join(buildDir, 'icon.ico');
  fs.writeFileSync(icoPath, icoBuffer);
  fs.writeFileSync(path.join(buildDir, 'installerIcon.ico'), icoBuffer);
  fs.writeFileSync(path.join(buildDir, 'uninstallerIcon.ico'), icoBuffer);
  fs.writeFileSync(path.join(clientPublicDir, 'favicon.ico'), icoBuffer);

  console.log(`[LOGO] Successfully created multi-resolution ICO at: ${icoPath} (${icoBuffer.length} bytes)`);
}

processLogo();
