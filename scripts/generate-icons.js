const fs = require('fs');
const path = require('path');
const { PNG } = require('../client/node_modules/pngjs');

function createVinewoodIcon() {
  const size = 256;
  const png = new PNG({ width: size, height: size });
  const center = size / 2;
  const radius = size * 0.46;
  const cornerRadius = size * 0.22;

  // Background burgundy tones: #350A13 to #84353F
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (size * y + x) << 2;

      // Rounded rect distance
      const dx = Math.max(Math.abs(x - center) - (center - cornerRadius - 8), 0);
      const dy = Math.max(Math.abs(y - center) - (center - cornerRadius - 8), 0);
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > cornerRadius) {
        // Transparent outside rounded rectangle
        png.data[idx] = 0;
        png.data[idx + 1] = 0;
        png.data[idx + 2] = 0;
        png.data[idx + 3] = 0;
        continue;
      }

      // Smooth antialiased border
      const edge = cornerRadius - dist;
      const alpha = Math.min(1, Math.max(0, edge));

      // Gradient from top dark cherry to bottom burgundy
      const t = y / size;
      let r = Math.round(56 + t * 76);   // #380B12 -> #84353F
      let g = Math.round(11 + t * 42);
      let b = Math.round(18 + t * 45);

      // Gold border accent (12px inset)
      if (edge < 12 && edge >= 2) {
        r = 212; // Gold #D4AF37
        g = 175;
        b = 55;
      }

      // Draw stylized letter "V" in center (from y: 64 to 192)
      // Left arm of V: (72, 70) to (128, 186)
      // Right arm of V: (184, 70) to (128, 186)
      const armWidth = 22;
      const nx = x - 128;
      const ny = y - 70;
      
      let isV = false;
      if (y >= 70 && y <= 186) {
        const expectedLeftX = -56 + (ny / 116) * 56;
        const expectedRightX = 56 - (ny / 116) * 56;
        if (Math.abs(nx - expectedLeftX) < armWidth / 2 || Math.abs(nx - expectedRightX) < armWidth / 2) {
          isV = true;
        }
      }

      // Center crown / diamond
      const cdx = Math.abs(nx);
      const cdy = Math.abs(y - 65);
      if (cdx + cdy < 14) {
        isV = true;
      }

      if (isV) {
        // Bright metallic gold / champagne
        const vt = (x + y) / (size * 2);
        r = Math.round(255 - vt * 25);
        g = Math.round(225 - vt * 40);
        b = Math.round(160 - vt * 60);
      }

      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = Math.round(255 * alpha);
    }
  }

  const buildDir = path.resolve(__dirname, '../build');
  if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir, { recursive: true });
  }

  const pngBuffer = PNG.sync.write(png);
  const pngPath = path.join(buildDir, 'icon.png');
  fs.writeFileSync(pngPath, pngBuffer);
  console.log(`[ICON] Generated PNG icon: ${pngPath} (${pngBuffer.length} bytes)`);

  // Build standard Windows ICO with embedded PNG
  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0); // reserved
  icoHeader.writeUInt16LE(1, 2); // image type 1 = icon
  icoHeader.writeUInt16LE(1, 4); // count = 1

  const dirEntry = Buffer.alloc(16);
  dirEntry.writeUInt8(0, 0); // width 256 (0)
  dirEntry.writeUInt8(0, 1); // height 256 (0)
  dirEntry.writeUInt8(0, 2); // color count 0
  dirEntry.writeUInt8(0, 3); // reserved
  dirEntry.writeUInt16LE(1, 4); // color planes
  dirEntry.writeUInt16LE(32, 6); // bits per pixel
  dirEntry.writeUInt32LE(pngBuffer.length, 8); // image size in bytes
  dirEntry.writeUInt32LE(22, 12); // image data offset (6 header + 16 entry = 22)

  const icoBuffer = Buffer.concat([icoHeader, dirEntry, pngBuffer]);
  const icoPath = path.join(buildDir, 'icon.ico');
  fs.writeFileSync(icoPath, icoBuffer);
  console.log(`[ICON] Generated ICO icon: ${icoPath} (${icoBuffer.length} bytes)`);
}

createVinewoodIcon();
