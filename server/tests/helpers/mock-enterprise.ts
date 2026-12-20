import type {
  AccessChangeRequest,
  ActivityLog,
  AiLog,
  AiQuota,
  ApiKey,
  AuditLog,
  BackgroundJob,
  ClosedPeriod,
  DataDeletionRequest,
  DailyRevenueSummary,
  EmailQueue,
  ErrorLog,
  ExternalIdentity,
  IdempotencyKey,
  LoginHistory,
  MasterVersion,
  Notification,
  NotificationPreference,
  OutboundWebhook,
  Permission,
  PrivacyConsent,
  Promo,
  ReportSummary,
  ReservationApproval,
  ReservationAttachment,
  ReservationComment,
  Role,
  RolePermission,
  UserRoleAssignment,
  UserSession,
  VerificationToken,
  WebhookDelivery,
} from "@prisma/client";

export interface EnterpriseStore {
  userSessions: UserSession[];
  loginHistories: LoginHistory[];
  externalIdentities: ExternalIdentity[];
  verificationTokens: VerificationToken[];
  roles: Role[];
  permissions: Permission[];
  rolePermissions: RolePermission[];
  userRoles: UserRoleAssignment[];
  accessChangeRequests: AccessChangeRequest[];
  masterVersions: MasterVersion[];
  privacyConsents: PrivacyConsent[];
  dataDeletionRequests: DataDeletionRequest[];
  promos: Promo[];
  idempotencyKeys: IdempotencyKey[];
  reservationAttachments: ReservationAttachment[];
  reservationApprovals: ReservationApproval[];
  reservationComments: ReservationComment[];
  closedPeriods: ClosedPeriod[];
  auditLogs: AuditLog[];
  activityLogs: ActivityLog[];
  errorLogs: ErrorLog[];
  dailyRevenueSummaries: DailyRevenueSummary[];
  aiLogs: AiLog[];
  aiQuotas: AiQuota[];
  reportSummaries: ReportSummary[];
  apiKeys: ApiKey[];
  outboundWebhooks: OutboundWebhook[];
  webhookDeliveries: WebhookDelivery[];
  emailQueue: EmailQueue[];
  backgroundJobs: BackgroundJob[];
  notifications: Notification[];
  notificationPreferences: NotificationPreference[];
}

export function createEnterpriseStore(): EnterpriseStore {
  return {
    userSessions: [],
    loginHistories: [],
    externalIdentities: [],
    verificationTokens: [],
    roles: [],
    permissions: [],
    rolePermissions: [],
    userRoles: [],
    accessChangeRequests: [],
    masterVersions: [],
    privacyConsents: [],
    dataDeletionRequests: [],
    promos: [],
    idempotencyKeys: [],
    reservationAttachments: [],
    reservationApprovals: [],
    reservationComments: [],
    closedPeriods: [],
    auditLogs: [],
    activityLogs: [],
    errorLogs: [],
    dailyRevenueSummaries: [],
    aiLogs: [],
    aiQuotas: [],
    reportSummaries: [],
    apiKeys: [],
    outboundWebhooks: [],
    webhookDeliveries: [],
    emailQueue: [],
    backgroundJobs: [],
    notifications: [],
    notificationPreferences: [],
  };
}

type MatchFn = (row: Record<string, unknown>, where?: Record<string, unknown>) => boolean;
type SortFn = (rows: Array<Record<string, unknown>>, orderBy?: unknown) => Array<Record<string, unknown>>;
type SelectFn = (row: Record<string, unknown>, select?: Record<string, boolean>) => Record<string, unknown>;

function applyUpdateOps(current: Record<string, unknown>, data: Record<string, unknown>): Record<string, unknown> {
  const next = { ...current };
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && "increment" in (v as Record<string, unknown>)) {
      const inc = Number((v as { increment: number }).increment);
      next[k] = Number(next[k] ?? 0) + inc;
    } else if (v !== undefined) {
      next[k] = v;
    }
  }
  return next;
}

function matchUniqueWhere(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  for (const [k, v] of Object.entries(where)) {
    if (v !== null && typeof v === "object" && !(v instanceof Date)) {
      for (const [subK, subV] of Object.entries(v as Record<string, unknown>)) {
        if (row[subK] !== subV) return false;
      }
    } else if (row[k] !== v) {
      return false;
    }
  }
  return true;
}

export function createEnterpriseDelegates(
  store: EnterpriseStore & { users: unknown[]; rooms: unknown[]; reservations: unknown[] },
  matchRecord: MatchFn,
  sortRows: SortFn,
  applySelect: SelectFn
) {
  const seqMap = new Map<string, number>();
  const nextId = (key: string) => {
    const cur = seqMap.get(key) ?? 1;
    seqMap.set(key, cur + 1);
    return cur;
  };

  function makeDelegate<K extends keyof EnterpriseStore>(
    key: K,
    defaults: Record<string, unknown> = {},
    options?: {
      immutable?: boolean;
      hydrate?: (row: Record<string, unknown>, include?: Record<string, unknown>) => Record<string, unknown>;
    }
  ) {
    const arr = () => store[key] as unknown as Array<Record<string, unknown>>;

    const formatRow = (row: Record<string, unknown>, include?: Record<string, unknown>, select?: Record<string, boolean>) => {
      if (select) return applySelect(row, select);
      if (options?.hydrate && include) return options.hydrate(row, include);
      return { ...row };
    };

    return {
      async findMany(args?: { where?: Record<string, unknown>; orderBy?: unknown; take?: number; skip?: number; include?: Record<string, unknown>; select?: Record<string, boolean> }) {
        let rows = arr().filter((r) => matchRecord(r, args?.where));
        rows = sortRows(rows, args?.orderBy);
        if (args?.skip) rows = rows.slice(args.skip);
        if (args?.take !== undefined) rows = rows.slice(0, args.take);
        return rows.map((r) => formatRow(r, args?.include, args?.select));
      },
      async findFirst(args?: { where?: Record<string, unknown>; orderBy?: unknown; include?: Record<string, unknown>; select?: Record<string, boolean> }) {
        let rows = arr().filter((r) => matchRecord(r, args?.where));
        rows = sortRows(rows, args?.orderBy);
        return rows[0] ? formatRow(rows[0], args?.include, args?.select) : null;
      },
      async findUnique(args: { where: Record<string, unknown>; include?: Record<string, unknown>; select?: Record<string, boolean> }) {
        const found = arr().find((r) => matchUniqueWhere(r, args.where));
        return found ? formatRow(found, args.include, args.select) : null;
      },
      async count(args?: { where?: Record<string, unknown> }) {
        return arr().filter((r) => matchRecord(r, args?.where)).length;
      },
      async create(args: { data: Record<string, unknown>; include?: Record<string, unknown>; select?: Record<string, boolean> }) {
        const now = new Date();
        const created: Record<string, unknown> = {
          id: nextId(String(key)),
          createdAt: now,
          updatedAt: now,
          ...defaults,
          ...(key === "userSessions" ? { lastActiveAt: now } : {}),
          ...args.data,
        };
        arr().push(created);
        return formatRow(created, args.include, args.select);
      },
      async update(args: { where: Record<string, unknown>; data: Record<string, unknown>; include?: Record<string, unknown>; select?: Record<string, boolean> }) {
        if (options?.immutable) throw new Error(`${String(key)} is append-only and immutable`);
        const idx = arr().findIndex((r) => matchUniqueWhere(r, args.where));
        if (idx === -1) throw new Error(`${String(key)} record not found`);
        const updated = applyUpdateOps(arr()[idx], args.data);
        if ("updatedAt" in arr()[idx]) updated.updatedAt = new Date();
        arr()[idx] = updated;
        return formatRow(updated, args.include, args.select);
      },
      async updateMany(args: { where?: Record<string, unknown>; data: Record<string, unknown> }) {
        if (options?.immutable) throw new Error(`${String(key)} is append-only and immutable`);
        let count = 0;
        for (let i = 0; i < arr().length; i++) {
          if (matchRecord(arr()[i], args.where)) {
            arr()[i] = applyUpdateOps(arr()[i], args.data);
            count++;
          }
        }
        return { count };
      },
      async upsert(args: { where: Record<string, unknown>; update: Record<string, unknown>; create: Record<string, unknown> }) {
        const idx = arr().findIndex((r) => matchUniqueWhere(r, args.where));
        if (idx !== -1) {
          const updated = applyUpdateOps(arr()[idx], args.update);
          if ("updatedAt" in arr()[idx]) updated.updatedAt = new Date();
          arr()[idx] = updated;
          return { ...updated };
        }
        const now = new Date();
        const created: Record<string, unknown> = {
          id: nextId(String(key)),
          createdAt: now,
          updatedAt: now,
          ...defaults,
          ...args.create,
        };
        arr().push(created);
        return { ...created };
      },
      async delete(args: { where: Record<string, unknown> }) {
        if (options?.immutable) throw new Error(`${String(key)} is append-only and cannot be deleted`);
        const idx = arr().findIndex((r) => matchUniqueWhere(r, args.where));
        if (idx === -1) throw new Error(`${String(key)} record not found`);
        const [removed] = arr().splice(idx, 1);
        return { ...removed };
      },
      async deleteMany(args?: { where?: Record<string, unknown> }) {
        if (options?.immutable) throw new Error(`${String(key)} is append-only and cannot be deleted`);
        let count = 0;
        for (let i = arr().length - 1; i >= 0; i--) {
          if (matchRecord(arr()[i], args?.where)) {
            arr().splice(i, 1);
            count++;
          }
        }
        return { count };
      },
    };
  }

  const hydrateRole = (row: Record<string, unknown>, include?: Record<string, unknown>) => {
    const out = { ...row };
    if (include?.permissions) {
      const rps = store.rolePermissions.filter((rp) => rp.roleId === row.id);
      out.permissions = rps.map((rp) => ({
        ...rp,
        permission: store.permissions.find((p) => p.id === rp.permissionId) ?? null,
      }));
    }
    if (include?.parentRole) {
      out.parentRole = store.roles.find((r) => r.id === row.parentRoleId) ?? null;
    }
    return out;
  };

  const hydrateUserRole = (row: Record<string, unknown>, include?: Record<string, unknown>) => {
    const out = { ...row };
    if (include?.role) {
      const r = store.roles.find((rl) => rl.id === row.roleId);
      out.role = r ? hydrateRole(r as unknown as Record<string, unknown>, (include.role as { include?: Record<string, unknown> }).include) : null;
    }
    return out;
  };

  return {
    userSession: makeDelegate("userSessions", { deviceName: "Browser", ipAddress: null, userAgent: null, isTrusted: true, revokedAt: null }),
    loginHistory: makeDelegate("loginHistories", { userId: null, ipAddress: null, userAgent: null, reason: null }),
    externalIdentity: makeDelegate("externalIdentities"),
    verificationToken: makeDelegate("verificationTokens", { usedAt: null }),
    role: makeDelegate("roles", { description: null, parentRoleId: null }, { hydrate: hydrateRole }),
    permission: makeDelegate("permissions", { description: null }),
    rolePermission: makeDelegate("rolePermissions"),
    userRoleAssignment: makeDelegate("userRoles", { grantedById: null, expiresAt: null, reason: null }, { hydrate: hydrateUserRole }),
    accessChangeRequest: makeDelegate("accessChangeRequests", { action: "grant", approvedById: null, status: "pending", decisionNote: null, decidedAt: null }),
    masterVersion: makeDelegate("masterVersions", { changedById: null, reason: null }),
    privacyConsent: makeDelegate("privacyConsents"),
    dataDeletionRequest: makeDelegate("dataDeletionRequests", { reason: null, status: "pending", processedAt: null }),
    promo: makeDelegate("promos", { discountType: "percent", maxUses: 100, usedCount: 0, minNights: 1, isActive: true }),
    idempotencyKey: makeDelegate("idempotencyKeys"),
    reservationAttachment: makeDelegate("reservationAttachments", { storagePath: null }),
    reservationApproval: makeDelegate("reservationApprovals", { approvedById: null, status: "pending", decisionNote: null, decidedAt: null }),
    reservationComment: makeDelegate("reservationComments", { mentionsJson: null, deletedAt: null, deletedById: null }),
    closedPeriod: makeDelegate("closedPeriods", { isLocked: true, reopenedById: null, reopenedAt: null, reopenReason: null }),
    auditLog: makeDelegate("auditLogs", { actorId: null, oldData: null, newData: null }, { immutable: true }),
    activityLog: makeDelegate("activityLogs", { userId: null, ipAddress: null, metadata: null }),
    errorLog: makeDelegate("errorLogs", { userId: null, stack: null, context: null }),
    dailyRevenueSummary: makeDelegate("dailyRevenueSummaries", { paidCount: 0, totalRevenue: 0, occupiedNights: 0 }),
    aiLog: makeDelegate("aiLogs", { sessionId: null, userId: null, toolsCalled: null, errorMessage: null, latencyMs: 0, estimatedCostUsd: 0 }),
    aiQuota: makeDelegate("aiQuotas", { dailyLimit: 30, usedToday: 0 }),
    reportSummary: makeDelegate("reportSummaries", { flaggedInaccurate: false, flagNote: null }),
    apiKey: makeDelegate("apiKeys", { revokedAt: null, lastUsedAt: null }),
    outboundWebhook: makeDelegate("outboundWebhooks", { isActive: true }),
    webhookDelivery: makeDelegate("webhookDeliveries", { status: "pending", attempts: 0, nextRetryAt: null, lastError: null }),
    emailQueue: makeDelegate("emailQueue", { status: "pending", attempts: 0, errorMessage: null, sentAt: null }),
    backgroundJob: makeDelegate("backgroundJobs", { status: "queued", attempts: 0, resultJson: null, errorMessage: null, completedAt: null }),
    notification: makeDelegate("notifications", { category: "sistem", isRead: false }),
    notificationPreference: makeDelegate("notificationPreferences", { enableBooking: true, enableSecurity: true, enablePromo: true, enableReport: false }),
  };
}
