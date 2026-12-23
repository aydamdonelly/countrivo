// Shared by the SEO checks. Not a check itself: a PNG reader small enough to keep the
// repository free of an image dependency.
import { inflateSync } from 'node:zlib';

/** @param {Uint8Array} bytes */
export function isPng(bytes) {
  return Buffer.from(bytes.subarray(0, 8)).toString('hex') === '89504e470d0a1a0a';
}

/**
 * Reads an 8-bit RGB or RGBA PNG without interlace, which is what next/og and Chromium
 * screenshots write. Throws on anything else.
 * @param {Buffer} bytes
 * @returns {{ width: number, height: number, pixel(x: number, y: number): [number, number, number] }}
 */
export function readPng(bytes) {
  if (!isPng(bytes)) throw new Error('not a PNG');
  let at = 8, width = 0, height = 0, colorType = 0;
  /** @type {Buffer[]} */
  const idat = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at), type = bytes.toString('latin1', at + 4, at + 8), chunk = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0); height = chunk.readUInt32BE(4); colorType = chunk[9];
      if (chunk[8] !== 8 || (colorType !== 2 && colorType !== 6) || chunk[12] !== 0) throw new Error(`unsupported PNG: depth ${chunk[8]}, colour type ${colorType}, interlace ${chunk[12]}`);
    }
    if (type === 'IDAT') idat.push(chunk);
    at += 12 + length;
  }
  const channels = colorType === 6 ? 4 : 3, stride = width * channels;
  /** @type {Buffer | null} */
  let pixels = null;
  const decode = () => {
    const raw = inflateSync(Buffer.concat(idat)), out = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
      const filter = raw[y * (stride + 1)];
      for (let x = 0; x < stride; x++) {
        const value = raw[y * (stride + 1) + 1 + x];
        const left = x >= channels ? out[y * stride + x - channels] : 0, up = y ? out[(y - 1) * stride + x] : 0, upLeft = x >= channels && y ? out[(y - 1) * stride + x - channels] : 0;
        let byte = value;
        if (filter === 1) byte = value + left;
        else if (filter === 2) byte = value + up;
        else if (filter === 3) byte = value + ((left + up) >> 1);
        else if (filter === 4) { const a = Math.abs(up - upLeft), b = Math.abs(left - upLeft), c = Math.abs(left + up - 2 * upLeft); byte = value + (a <= b && a <= c ? left : b <= c ? up : upLeft); }
        out[y * stride + x] = byte & 255;
      }
    }
    return out;
  };
  return {
    width,
    height,
    pixel(x, y) {
      if (x < 0 || y < 0 || x >= width || y >= height) throw new Error(`pixel ${x},${y} is outside ${width}x${height}`);
      pixels ??= decode();
      const i = y * stride + x * channels;
      return [pixels[i], pixels[i + 1], pixels[i + 2]];
    },
  };
}
