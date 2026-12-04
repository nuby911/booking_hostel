import crypto from "node:crypto";
import { env } from "./env";
import { AppError } from "../middlewares/error.middleware";

export interface UploadRoomImageInput {
  roomId: number;
  buffer: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface UploadRoomImageResult {
  imageUrl: string;
  storagePath: string;
}

export interface StorageGateway {
  uploadRoomImage(input: UploadRoomImageInput): Promise<UploadRoomImageResult>;
  deleteRoomImage(storagePath: string): Promise<void>;
}

const MIME_TO_EXT: Record<UploadRoomImageInput["mimeType"], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function createSupabaseStorageGateway(options?: {
  url?: string;
  serviceRoleKey?: string;
  bucket?: string;
}): StorageGateway {
  const baseUrl = (options?.url ?? env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const serviceRoleKey =
    options?.serviceRoleKey ?? env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const bucket = options?.bucket ?? env.SUPABASE_STORAGE_BUCKET;

  function requireConfig(): {
    baseUrl: string;
    serviceRoleKey: string;
    bucket: string;
  } {
    if (!baseUrl || !serviceRoleKey) {
      throw new AppError(503, "Konfigurasi Supabase Storage belum tersedia");
    }
    return { baseUrl, serviceRoleKey, bucket };
  }

  return {
    async uploadRoomImage(
      input: UploadRoomImageInput
    ): Promise<UploadRoomImageResult> {
      const cfg = requireConfig();
      const ext = MIME_TO_EXT[input.mimeType];
      const storagePath = `rooms/${input.roomId}/${Date.now()}-${crypto
        .randomBytes(4)
        .toString("hex")}.${ext}`;

      const uploadUrl = `${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(
        cfg.bucket
      )}/${storagePath}`;

      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          apikey: cfg.serviceRoleKey,
          Authorization: `Bearer ${cfg.serviceRoleKey}`,
          "Content-Type": input.mimeType,
          "x-upsert": "false",
        },
        body: new Uint8Array(input.buffer),
      });

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as {
          message?: string;
          error?: string;
        } | null;
        const detail =
          errPayload?.message || errPayload?.error || `HTTP ${res.status}`;
        throw new AppError(502, `Gagal mengunggah foto (${detail})`);
      }

      const imageUrl = `${cfg.baseUrl}/storage/v1/object/public/${encodeURIComponent(
        cfg.bucket
      )}/${storagePath}`;

      return { imageUrl, storagePath };
    },

    async deleteRoomImage(storagePath: string): Promise<void> {
      if (!storagePath) return;
      const cfg = requireConfig();
      const deleteUrl = `${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(
        cfg.bucket
      )}`;

      const res = await fetch(deleteUrl, {
        method: "DELETE",
        headers: {
          apikey: cfg.serviceRoleKey,
          Authorization: `Bearer ${cfg.serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: [storagePath] }),
      });

      if (!res.ok && res.status !== 404) {
        const errPayload = (await res.json().catch(() => null)) as {
          message?: string;
          error?: string;
        } | null;
        const detail =
          errPayload?.message || errPayload?.error || `HTTP ${res.status}`;
        throw new AppError(502, `Gagal menghapus foto dari storage (${detail})`);
      }
    },
  };
}
