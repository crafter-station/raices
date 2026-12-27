import {
  closeSync,
  fdatasyncSync,
  mkdirSync,
  openSync,
  renameSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { dirname, join } from "node:path";

export type WriteOptions = {
  mode?: number;
  encoding?: BufferEncoding;
};

export function atomicWrite(
  filePath: string,
  content: string | Buffer,
  options: WriteOptions = {},
): void {
  const { mode = 0o644, encoding = "utf8" } = options;
  const dir = dirname(filePath);
  const tmpPath = join(
    dir,
    `.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`,
  );

  mkdirSync(dir, { recursive: true });

  const data = typeof content === "string" ? Buffer.from(content, encoding) : content;
  const fd = openSync(tmpPath, "w", mode);
  try {
    let written = 0;
    while (written < data.length) {
      const n = writeSync(fd, data, written, data.length - written);
      if (n <= 0) throw new Error("Partial write failed (0 bytes written).");
      written += n;
    }
    fdatasyncSync(fd);
  } catch (err) {
    try {
      closeSync(fd);
    } catch {
      // ignore close error
    }
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
  closeSync(fd);

  try {
    renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function atomicWriteJson(
  filePath: string,
  value: unknown,
  options: WriteOptions = {},
): void {
  atomicWrite(filePath, `${JSON.stringify(value, null, 2)}\n`, options);
}
