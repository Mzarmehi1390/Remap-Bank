// Lightweight image header reader. No external dependency.
// Used by the media upload endpoint to record real dimensions and format.

export type ImageMeta = {
  format: string;
  mime: string;
  width: number | null;
  height: number | null;
};

const MIME = {
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
} as const;

export function detectImage(buf: Buffer): ImageMeta | null {
  if (buf.length < 16) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {
      format: "png",
      mime: MIME.png!,
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }
  // GIF
  if (buf.subarray(0, 3).toString("ascii") === "GIF") {
    return {
      format: "gif",
      mime: MIME.gif!,
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8),
    };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1]!;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const len = buf.readUInt16BE(i + 2);
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        return {
          format: "jpeg",
          mime: MIME.jpeg!,
          height: buf.readUInt16BE(i + 5),
          width: buf.readUInt16BE(i + 7),
        };
      }
      if (len < 2) break;
      i += 2 + len;
    }
    return { format: "jpeg", mime: MIME.jpeg!, width: null, height: null };
  }
  // WebP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    const chunk = buf.subarray(12, 16).toString("ascii");
    if (chunk === "VP8X" && buf.length >= 30) {
      const w = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      const h = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
      return { format: "webp", mime: MIME.webp!, width: w, height: h };
    }
    if (chunk === "VP8 " && buf.length >= 30) {
      return {
        format: "webp",
        mime: MIME.webp!,
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff,
      };
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const b = buf.subarray(21, 25);
      const bits = b[0]! | (b[1]! << 8) | (b[2]! << 16) | (b[3]! << 24);
      return {
        format: "webp",
        mime: MIME.webp!,
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    return { format: "webp", mime: MIME.webp!, width: null, height: null };
  }
  // AVIF / HEIF — find the "ispe" box
  if (buf.length > 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      const idx = buf.indexOf(Buffer.from("ispe", "ascii"));
      if (idx >= 0 && idx + 16 <= buf.length) {
        return {
          format: "avif",
          mime: MIME.avif!,
          width: buf.readUInt32BE(idx + 8),
          height: buf.readUInt32BE(idx + 12),
        };
      }
      return { format: "avif", mime: MIME.avif!, width: null, height: null };
    }
  }
  return null;
}

export function formatFromName(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg") return "jpeg";
  return ext;
}
