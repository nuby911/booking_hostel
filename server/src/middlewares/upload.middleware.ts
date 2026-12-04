import type { NextFunction, Request, Response } from "express";
import { sendError } from "../utils/response";

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export interface UploadedImageFile {
  fieldName: string;
  originalName: string;
  mimeType: AllowedImageMime;
  size: number;
  buffer: Buffer;
}

declare global {
  namespace Express {
    interface Request {
      uploadedFile?: UploadedImageFile;
    }
  }
}

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_PAYLOAD_BYTES = Math.floor(2.5 * 1024 * 1024); // 2.5 MB incl. multipart headers

const ALLOWED_MIMES = new Set<string>([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function detectImageMagicBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function extractBoundary(contentType: string): string | null {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

function splitBuffer(buf: Buffer, delimiter: Buffer): Buffer[] {
  const parts: Buffer[] = [];
  let start = 0;
  while (start < buf.length) {
    const idx = buf.indexOf(delimiter, start);
    if (idx === -1) {
      parts.push(buf.subarray(start));
      break;
    }
    parts.push(buf.subarray(start, idx));
    start = idx + delimiter.length;
  }
  return parts;
}

export function parseSingleImageUpload(fieldName: string = "image") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const contentType = req.headers["content-type"] ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      sendError(res, "Format upload harus multipart/form-data", 400);
      return;
    }

    const boundary = extractBoundary(contentType);
    if (!boundary) {
      sendError(res, "Boundary multipart tidak valid", 400);
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on("data", (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_PAYLOAD_BYTES) {
        aborted = true;
        sendError(res, "Ukuran file maksimal 2 MB", 400);
        return;
      }
      chunks.push(chunk);
    });

    req.on("error", () => {
      if (!aborted) {
        aborted = true;
        sendError(res, "Gagal membaca data upload", 400);
      }
    });

    req.on("end", () => {
      if (aborted) return;

      const rawBody = Buffer.concat(chunks);
      const delimiter = Buffer.from(`--${boundary}`, "utf8");
      const headerSep = Buffer.from("\r\n\r\n", "utf8");
      const rawParts = splitBuffer(rawBody, delimiter);

      const fields: Record<string, string> = {};
      let foundFile: UploadedImageFile | undefined;

      for (const rawPart of rawParts) {
        if (rawPart.length === 0) continue;
        if (rawPart.subarray(0, 2).toString("ascii") === "--") continue;

        let part = rawPart;
        if (part[0] === 0x0d && part[1] === 0x0a) {
          part = part.subarray(2);
        }

        const sepIdx = part.indexOf(headerSep);
        if (sepIdx === -1) continue;

        const headerText = part.subarray(0, sepIdx).toString("utf8");
        let body = part.subarray(sepIdx + headerSep.length);
        if (
          body.length >= 2 &&
          body[body.length - 2] === 0x0d &&
          body[body.length - 1] === 0x0a
        ) {
          body = body.subarray(0, body.length - 2);
        }

        const nameMatch = /name="([^"]+)"/i.exec(headerText);
        if (!nameMatch) continue;
        const partName = nameMatch[1];

        const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
        if (filenameMatch) {
          if (partName !== fieldName) continue;
          const originalName = filenameMatch[1] || "upload";
          const mimeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headerText);
          const declaredMime = (mimeMatch?.[1] ?? "").trim().toLowerCase();

          if (body.length === 0) {
            sendError(res, "File gambar kosong", 400);
            return;
          }

          if (body.length > MAX_FILE_BYTES) {
            sendError(res, "Ukuran file maksimal 2 MB", 400);
            return;
          }

          const detectedMime = detectImageMagicBytes(body);
          if (!detectedMime) {
            sendError(
              res,
              "Format gambar harus JPG, PNG, atau WebP yang valid",
              400
            );
            return;
          }

          if (declaredMime && !ALLOWED_MIMES.has(declaredMime)) {
            sendError(res, "Format gambar hanya mendukung JPG, PNG, atau WebP", 400);
            return;
          }

          foundFile = {
            fieldName: partName,
            originalName,
            mimeType: detectedMime,
            size: body.length,
            buffer: body,
          };
        } else {
          fields[partName] = body.toString("utf8").trim();
        }
      }

      if (!foundFile) {
        sendError(res, `File '${fieldName}' wajib diunggah`, 400);
        return;
      }

      req.body = fields;
      req.uploadedFile = foundFile;
      next();
    });
  };
}
