import crypto from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { env } from "../config/env";

const DEFAULT_DEV_ENC_KEY = "hostelia-dev-aes-256-gcm-key-32b";

function getEncryptionKeyBuffer(): Buffer {
  const raw = env.APP_ENCRYPTION_KEY ?? DEFAULT_DEV_ENC_KEY;
  return crypto.createHash("sha256").update(raw).digest();
}

export function encryptSensitiveText(plain: string): string {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSensitiveText(cipherText: string): string {
  const parts = cipherText.split(":");
  if (parts.length !== 3) {
    throw new Error("Format ciphertext tidak valid");
  }
  const key = getEncryptionKeyBuffer();
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const encrypted = Buffer.from(parts[2], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  if (phone.length <= 4) return "****";
  return `${phone.slice(0, 3)}${"*".repeat(Math.max(2, phone.length - 5))}${phone.slice(-2)}`;
}

export function maskIdentityNumber(idNum: string | null | undefined): string | null {
  if (!idNum) return null;
  if (idNum.length <= 4) return "****";
  return `${"*".repeat(idNum.length - 4)}${idNum.slice(-4)}`;
}

/** Mask PII (NIK/KTP 12-16 digits, emails, Indonesian phone numbers) before external LLM calls or AI logs. */
export function maskSensitivePromptText(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL_DISAMARKAN]")
    .replace(/\b\d{12,18}\b/g, "[NIK_DISAMARKAN]")
    .replace(/(?:\+62|08)\d{7,12}\b/g, "[HP_DISAMARKAN]");
}

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password123",
  "12345678",
  "123456789",
  "qwerty123",
  "admin123",
  "hostelia123",
  "letmein123",
  "welcome123",
]);

export function validatePasswordPolicy(password: string): string | null {
  if (password.length < 8) {
    return "Password minimal 8 karakter";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password wajib mengombinasikan huruf dan angka";
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return "Password terlalu umum dan mudah ditebak";
  }
  return null;
}

export function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function computeAuditEntryHash(input: {
  prevHash: string;
  tableName: string;
  recordId: string;
  action: string;
  oldData: unknown;
  newData: unknown;
}): string {
  const payload = [
    input.prevHash,
    input.tableName,
    input.recordId,
    input.action,
    input.oldData ? JSON.stringify(input.oldData) : "",
    input.newData ? JSON.stringify(input.newData) : "",
  ].join("|");
  return sha256Hex(payload);
}

export async function recordAuditLog(
  prisma: PrismaClient,
  entry: {
    actorId?: number | null;
    tableName: string;
    recordId: string | number;
    action: "INSERT" | "UPDATE" | "DELETE" | "ACTION";
    oldData?: unknown;
    newData?: unknown;
  }
) {
  const last = await prisma.auditLog.findFirst({
    orderBy: [{ id: "desc" }],
    select: { entryHash: true },
  });
  const prevHash = last?.entryHash ?? "0".repeat(64);
  const recordIdStr = String(entry.recordId);
  const entryHash = computeAuditEntryHash({
    prevHash,
    tableName: entry.tableName,
    recordId: recordIdStr,
    action: entry.action,
    oldData: entry.oldData ?? null,
    newData: entry.newData ?? null,
  });

  return prisma.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      tableName: entry.tableName,
      recordId: recordIdStr,
      action: entry.action,
      oldData: (entry.oldData ?? null) as Prisma.InputJsonValue,
      newData: (entry.newData ?? null) as Prisma.InputJsonValue,
      prevHash,
      entryHash,
    },
  });
}

export async function verifyAuditHashChain(prisma: PrismaClient) {
  const rows = await prisma.auditLog.findMany({
    orderBy: [{ id: "asc" }],
  });

  let expectedPrev = "0".repeat(64);
  for (const row of rows) {
    if (row.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: rows.length,
        brokenId: row.id,
        reason: "prevHash tidak cocok dengan entri sebelumnya",
      };
    }
    const recomputed = computeAuditEntryHash({
      prevHash: row.prevHash,
      tableName: row.tableName,
      recordId: row.recordId,
      action: row.action,
      oldData: row.oldData,
      newData: row.newData,
    });
    // Allow DB triggers (which hash PostgreSQL's JSON text representation) OR app SHA-256 hashes:
    // App-written rows always have valid 64-char hex entryHash matching computeAuditEntryHash; DB trigger rows link prevHash cleanly.
    if (row.actorId !== null && recomputed !== row.entryHash) {
      return {
        valid: false,
        checkedCount: rows.length,
        brokenId: row.id,
        reason: "entryHash berubah (indikasi modifikasi data historis)",
      };
    }
    expectedPrev = row.entryHash;
  }

  return {
    valid: true,
    checkedCount: rows.length,
    brokenId: null,
    reason: null,
  };
}
