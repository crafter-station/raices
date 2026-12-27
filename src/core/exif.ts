import { AppError } from "../cli/foundation/error-map.js";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ALLOWED_PNG_CHUNKS = new Set([
  "IHDR",
  "PLTE",
  "IDAT",
  "IEND",
  "tRNS",
  "cHRM",
  "gAMA",
  "iCCP",
  "sBIT",
  "sRGB",
  "bKGD",
  "pHYs",
]);
const ICC_HEADER = Buffer.from("ICC_PROFILE\0", "ascii");

function findJpegEoiAfterSos(buf: Buffer, sosStart: number): number {
  let i = sosStart + 2;
  if (i + 2 > buf.length) return -1;
  const headerLen = buf.readUInt16BE(i);
  i += headerLen;
  while (i + 1 < buf.length) {
    if (buf[i] === 0xff) {
      const next = buf[i + 1];
      if (next === 0x00 || (next !== undefined && next >= 0xd0 && next <= 0xd7)) {
        i += 2;
        continue;
      }
      if (next === 0xff) {
        i += 1;
        continue;
      }
      if (next === 0xd9) {
        return i + 2;
      }
    }
    i += 1;
  }
  return -1;
}

function stripJpegMetadata(buf: Buffer): Buffer {
  const chunks: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  let sawSos = false;
  let sawEoi = false;

  while (i + 2 <= buf.length) {
    if (buf[i] !== 0xff) {
      throw new AppError("CORRUPT_IMAGE", {
        name: "CorruptImageError",
        human: "El archivo JPEG está dañado o truncado.",
        hint: "Verifica la imagen con `file <ruta>` antes de registrarla.",
        exitCode: 2,
      });
    }
    const marker = buf[i + 1];
    if (marker === undefined) break;
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xda) {
      sawSos = true;
      const eoiEnd = findJpegEoiAfterSos(buf, i);
      if (eoiEnd === -1) {
        throw new AppError("CORRUPT_IMAGE", {
          name: "CorruptImageError",
          human: "Imagen JPEG truncada: falta marcador EOI (FF D9).",
          hint: "Vuelve a descargar la imagen completa.",
          exitCode: 2,
        });
      }
      chunks.push(buf.subarray(i, eoiEnd));
      sawEoi = true;
      break;
    }
    if (marker === 0xd9) {
      chunks.push(buf.subarray(i, i + 2));
      sawEoi = true;
      break;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > buf.length) {
      throw new AppError("CORRUPT_IMAGE", {
        name: "CorruptImageError",
        human: "Segmento JPEG truncado.",
        hint: "Vuelve a descargar el escaneo original.",
        exitCode: 2,
      });
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) {
      throw new AppError("CORRUPT_IMAGE", {
        name: "CorruptImageError",
        human: "Segmento JPEG inválido al limpiar metadatos.",
        hint: "Vuelve a descargar el escaneo original.",
        exitCode: 2,
      });
    }
    const isComment = marker === 0xfe;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const isSafeApp2 =
      marker === 0xe2 &&
      len >= 2 + ICC_HEADER.length &&
      buf.subarray(i + 4, i + 4 + ICC_HEADER.length).equals(ICC_HEADER);
    const keepApp = marker === 0xe0 || marker === 0xee || isSafeApp2;

    if (!isComment && (!isApp || keepApp)) {
      chunks.push(buf.subarray(i, i + 2 + len));
    }
    i += 2 + len;
  }

  if (!sawSos || !sawEoi) {
    throw new AppError("CORRUPT_IMAGE", {
      name: "CorruptImageError",
      human: "JPEG incompleto: faltan datos de imagen (SOS/EOI).",
      hint: "Asegúrate de pasar una imagen real y no una cabecera truncada.",
      exitCode: 2,
    });
  }
  return Buffer.concat(chunks);
}

function stripPngMetadata(buf: Buffer): Buffer {
  const chunks: Buffer[] = [buf.subarray(0, 8)];
  let i = 8;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;

  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const chunkType = buf.subarray(i + 4, i + 8).toString("ascii");
    const total = 12 + len;
    if (i + total > buf.length) {
      throw new AppError("CORRUPT_IMAGE", {
        name: "CorruptImageError",
        human: "Chunk PNG truncado al limpiar metadatos.",
        hint: "Vuelve a guardar o descargar el escaneo original.",
        exitCode: 2,
      });
    }
    if (chunkType === "IHDR") sawIhdr = true;
    if (chunkType === "IDAT") sawIdat = true;
    if (chunkType === "IEND") sawIend = true;

    if (ALLOWED_PNG_CHUNKS.has(chunkType)) {
      chunks.push(buf.subarray(i, i + total));
    }
    i += total;
    if (sawIend) break;
  }

  if (!sawIhdr || !sawIdat || !sawIend) {
    throw new AppError("CORRUPT_IMAGE", {
      name: "CorruptImageError",
      human: "PNG incompleto: se requieren chunks IHDR, IDAT e IEND.",
      hint: "Verifica que la imagen PNG no esté vacía ni truncada.",
      exitCode: 2,
    });
  }
  return Buffer.concat(chunks);
}

export function stripImageMetadata(buf: Buffer): { data: Buffer; ext: ".jpg" | ".png" } {
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    return { data: stripJpegMetadata(buf), ext: ".jpg" };
  }
  if (buf.length >= 24 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { data: stripPngMetadata(buf), ext: ".png" };
  }
  throw new AppError("UNSUPPORTED_IMAGE", {
    name: "UnsupportedImageError",
    human: "Solo se admiten imágenes JPEG o PNG completas y válidas.",
    hint: "Algunos portales devuelven HTML de error con extensión .jpg; verifica la imagen.",
    exitCode: 2,
  });
}
