import { open } from 'node:fs/promises';

// Byte awal tiap tipe gambar, untuk mendeteksi file palsu.
const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) =>
    b
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) =>
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP',
};

export async function matchesSignature(
  path: string,
  mimeType: string,
): Promise<boolean> {
  const check = SIGNATURES[mimeType];
  if (!check) return false;
  const fh = await open(path, 'r');
  try {
    const buf = Buffer.alloc(16);
    const { bytesRead } = await fh.read(buf, 0, 16, 0);
    return check(buf.subarray(0, bytesRead));
  } finally {
    await fh.close();
  }
}
