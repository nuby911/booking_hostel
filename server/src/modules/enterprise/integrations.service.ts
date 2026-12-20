import crypto from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { createEmailGateway, type EmailGateway } from "../../config/email";
import { AppError } from "../../middlewares/error.middleware";
import { recordAuditLog, sha256Hex } from "../../utils/security";

export type WebhookHttpSender = (
  url: string,
  body: string,
  headers: Record<string, string>
) => Promise<{ ok: boolean; status: number; error?: string }>;

const defaultWebhookSender: WebhookHttpSender = async (url, body, headers) => {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok, status: res.status, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : "Network error" };
  }
};

export function signWebhookPayload(secret: string, bodyJson: string): string {
  return crypto.createHmac("sha256", secret).update(bodyJson).digest("hex");
}

/**
 * Enqueues outgoing emails with deduplication key to prevent duplicate sends across retries.
 */
export async function enqueueEmail(
  prisma: PrismaClient,
  input: {
    recipient: string;
    subject: string;
    htmlBody: string;
    dedupKey?: string;
  }
) {
  if (!prisma?.emailQueue?.findUnique) return null;
  const dedupKey =
    input.dedupKey ??
    sha256Hex(`${input.recipient}|${input.subject}|${Date.now()}|${Math.random()}`).slice(0, 64);

  const existing = await prisma.emailQueue.findUnique({ where: { dedupKey } });
  if (existing) return existing;

  return prisma.emailQueue.create({
    data: {
      recipient: input.recipient,
      subject: input.subject.slice(0, 200),
      htmlBody: input.htmlBody,
      status: "pending",
      attempts: 0,
      dedupKey,
    },
  });
}

/**
 * Dispatches signed outbound webhook notifications for subscribed active webhooks
 * and records failed deliveries for exponential backoff retries.
 */
export async function dispatchOutboundWebhook(
  prisma: PrismaClient,
  event: string,
  payload: Record<string, unknown>,
  sender: WebhookHttpSender = defaultWebhookSender
) {
  if (!prisma?.outboundWebhook?.findMany) return [];
  const targets = await prisma.outboundWebhook.findMany({
    where: { event, isActive: true },
  });

  const results = [];
  for (const hook of targets) {
    const bodyString = JSON.stringify({
      event,
      sentAt: new Date().toISOString(),
      data: payload,
    });
    const signature = signWebhookPayload(hook.secret, bodyString);
    const res = await sender(hook.targetUrl, bodyString, {
      "Content-Type": "application/json",
      "X-Hostelia-Event": event,
      "X-Hostelia-Signature": signature,
    });

    const delivery = await prisma.webhookDelivery.create({
      data: {
        webhookId: hook.id,
        event,
        payload: payload as Prisma.InputJsonValue,
        signature,
        status: res.ok ? "sent" : "failed",
        attempts: 1,
        nextRetryAt: res.ok ? null : new Date(Date.now() + 60_000),
        lastError: res.error ?? null,
      },
    });
    results.push(delivery);
  }
  return results;
}

export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailGateway: EmailGateway = createEmailGateway(),
    private readonly webhookSender: WebhookHttpSender = defaultWebhookSender
  ) {}

  // ==================== API KEYS ====================
  async listMyApiKeys(userId: number) {
    const rows = await this.prisma.apiKey.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }],
    });
    return rows.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      revokedAt: k.revokedAt ? k.revokedAt.toISOString() : null,
      lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
      createdAt: k.createdAt.toISOString(),
    }));
  }

  async createApiKey(userId: number, name: string) {
    const rawSecret = `hst_live_${crypto.randomBytes(20).toString("hex")}`;
    const keyPrefix = rawSecret.slice(0, 16);
    const created = await this.prisma.apiKey.create({
      data: {
        userId,
        name: name.trim(),
        keyPrefix,
        keyHash: sha256Hex(rawSecret),
      },
    });
    await recordAuditLog(this.prisma, {
      actorId: userId,
      tableName: "api_keys",
      recordId: created.id,
      action: "INSERT",
      newData: { name: created.name, keyPrefix: created.keyPrefix },
    });
    return {
      id: created.id,
      name: created.name,
      keyPrefix: created.keyPrefix,
      rawKey: rawSecret,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async revokeApiKey(userId: number, keyId: number) {
    const existing = await this.prisma.apiKey.findUnique({ where: { id: keyId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError(404, "API key tidak ditemukan");
    }
    const updated = await this.prisma.apiKey.update({
      where: { id: keyId },
      data: { revokedAt: new Date() },
    });
    return { id: updated.id, revokedAt: updated.revokedAt?.toISOString() ?? null };
  }

  // ==================== OUTBOUND WEBHOOKS ====================
  async listWebhooks() {
    const [hooks, deliveries] = await Promise.all([
      this.prisma.outboundWebhook.findMany({ orderBy: [{ createdAt: "desc" }] }),
      this.prisma.webhookDelivery.findMany({ orderBy: [{ createdAt: "desc" }], take: 50 }),
    ]);
    return { hooks, deliveries };
  }

  async createWebhook(actorId: number, input: { targetUrl: string; event: string; secret?: string }) {
    const secret = input.secret?.trim() || `whsec_${crypto.randomBytes(16).toString("hex")}`;
    const created = await this.prisma.outboundWebhook.create({
      data: {
        targetUrl: input.targetUrl,
        event: input.event,
        secret,
        isActive: true,
      },
    });
    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "outbound_webhooks",
      recordId: created.id,
      action: "INSERT",
      newData: { targetUrl: created.targetUrl, event: created.event },
    });
    return created;
  }

  async deleteWebhook(id: number) {
    const existing = await this.prisma.outboundWebhook.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "Webhook tidak ditemukan");
    await this.prisma.outboundWebhook.delete({ where: { id } });
    return { id };
  }

  async triggerEvent(event: string, payload: Record<string, unknown>) {
    return dispatchOutboundWebhook(this.prisma, event, payload, this.webhookSender);
  }

  async retryFailedDeliveries() {
    const failedRows = await this.prisma.webhookDelivery.findMany({
      where: { status: "failed" },
      take: 30,
    });
    let retried = 0;
    let succeeded = 0;
    for (const row of failedRows) {
      if (row.attempts >= 5) continue;
      const hook = await this.prisma.outboundWebhook.findUnique({
        where: { id: row.webhookId },
      });
      if (!hook || !hook.isActive) continue;

      retried++;
      const bodyStr = JSON.stringify({
        event: row.event,
        retryAttempt: row.attempts + 1,
        data: row.payload,
      });
      const res = await this.webhookSender(hook.targetUrl, bodyStr, {
        "Content-Type": "application/json",
        "X-Hostelia-Event": row.event,
        "X-Hostelia-Signature": row.signature,
      });
      if (res.ok) succeeded++;

      const backoffMs = Math.pow(2, row.attempts) * 60_000;
      await this.prisma.webhookDelivery.update({
        where: { id: row.id },
        data: {
          status: res.ok ? "sent" : "failed",
          attempts: row.attempts + 1,
          nextRetryAt: res.ok ? null : new Date(Date.now() + backoffMs),
          lastError: res.error ?? null,
        },
      });
    }
    return { retried, succeeded };
  }

  // ==================== EMAIL OUTBOX QUEUE ====================
  async listEmailQueue() {
    return this.prisma.emailQueue.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 80,
    });
  }

  async processEmailQueue() {
    const pending = await this.prisma.emailQueue.findMany({
      where: { status: "pending" },
      take: 30,
    });

    let sentCount = 0;
    let failedCount = 0;
    for (const job of pending) {
      try {
        await this.emailGateway.sendEmail({
          to: job.recipient,
          subject: job.subject,
          html: job.htmlBody,
          text: job.htmlBody.replace(/<[^>]+>/g, " ").trim(),
        });
        await this.prisma.emailQueue.update({
          where: { id: job.id },
          data: { status: "sent", attempts: job.attempts + 1, sentAt: new Date(), errorMessage: null },
        });
        sentCount++;
      } catch (err) {
        await this.prisma.emailQueue.update({
          where: { id: job.id },
          data: {
            status: job.attempts + 1 >= 3 ? "failed" : "pending",
            attempts: job.attempts + 1,
            errorMessage: err instanceof Error ? err.message : "Email send failed",
          },
        });
        failedCount++;
      }
    }
    return { processed: pending.length, sentCount, failedCount };
  }
}
