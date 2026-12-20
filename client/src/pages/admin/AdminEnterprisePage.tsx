import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  Bot,
  CalendarClock,
  CheckCircle2,
  Database,
  Download,
  FileSearch,
  KeyRound,
  Play,
  RefreshCw,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ApiKeyItem } from "@/types";

type EnterpriseTab = "rbac" | "audit" | "promos" | "ai" | "system";

export function AdminEnterprisePage() {
  const [tab, setTab] = useState<EnterpriseTab>("rbac");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // RBAC & Approvals
  const [rbacMatrix, setRbacMatrix] = useState<{
    roles: Array<{ id: number; code: string; name: string; parentRoleId: number | null; permissionCodes: string[] }>;
    permissions: Array<{ id: number; code: string; module: string; action: string }>;
  } | null>(null);
  const [approvals, setApprovals] = useState<
    Array<{ id: number; reservationId: number; actionType: string; status: string; reason: string; createdAt: string }>
  >([]);
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newRoleName, setNewRoleName] = useState("");

  // Audit & Integrity
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: number; tableName: string; recordId: string; action: string; entryHash: string; createdAt: string }>
  >([]);
  const [chainResult, setChainResult] = useState<{ valid: boolean; checkedCount: number; brokenId?: number; reason?: string } | null>(null);
  const [suspicious, setSuspicious] = useState<{ alertCount: number; alerts: Array<{ severity: string; type: string; detail: string }> } | null>(null);
  const [timelineCode, setTimelineCode] = useState("");
  const [timelineEvents, setTimelineEvents] = useState<Array<{ timestamp: string; category: string; title: string; detail: string }>>([]);

  // Promos & Periods
  const [promos, setPromos] = useState<
    Array<{ id: number; code: string; name: string; discountType: string; discountValue: number; usedCount: number; maxUses: number; isActive: boolean }>
  >([]);
  const [promoCode, setPromoCode] = useState("");
  const [promoName, setPromoName] = useState("");
  const [promoValue, setPromoValue] = useState("15");
  const [periods, setPeriods] = useState<
    Array<{ id: number; periodMonth: string; isLocked: boolean; closedAt: string; reopenReason: string | null }>
  >([]);
  const [periodMonth, setPeriodMonth] = useState("2026-11");
  const [reopenReason, setReopenReason] = useState("");

  // AI & Analytics
  const [aiLogs, setAiLogs] = useState<Array<{ id: number; model: string; promptMasked: string; status: string; latencyMs: number; createdAt: string }>>([]);
  const [aiEval, setAiEval] = useState<{ totalQuestions: number; passedCount: number; passRatePct: number } | null>(null);
  const [aiSummary, setAiSummary] = useState<{ periodKey: string; summaryText: string; cached: boolean; flaggedInaccurate: boolean } | null>(null);
  const [crosstab, setCrosstab] = useState<{ year: number; months: string[]; rows: Array<{ roomId: number; roomNumber: string; roomName: string; yearTotal: number; monthly: number[] }> } | null>(null);

  // System, Jobs, Webhooks, API Keys & Backup
  const [health, setHealth] = useState<{
    status: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    queues: { queuedJobs: number; pendingEmails: number; failedWebhooks: number };
    errorLogsCount: number;
    activeSessions: number;
  } | null>(null);
  const [jobs, setJobs] = useState<Array<{ id: number; jobType: string; status: string; attempts: number; createdAt: string }>>([]);
  const [webhooks, setWebhooks] = useState<Array<{ id: number; targetUrl: string; event: string; isActive: boolean }>>([]);
  const [whUrl, setWhUrl] = useState("");
  const [whEvent, setWhEvent] = useState("reservation.created");
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [keyName, setKeyName] = useState("");
  const [latestRawKey, setLatestRawKey] = useState<string | null>(null);
  const [pitrResult, setPitrResult] = useState<{ targetTimestamp: string; replayedEvents: number; entitiesReconstructed: number } | null>(null);

  const showErr = (err: unknown, fallback: string) => {
    setFeedback({ type: "err", text: err instanceof ApiError ? err.message : fallback });
  };

  const loadTabData = async (current: EnterpriseTab) => {
    setFeedback(null);
    try {
      if (current === "rbac") {
        const [m, a] = await Promise.all([
          api.get<typeof rbacMatrix>("/rbac/matrix"),
          api.get<typeof approvals>("/admin/approvals"),
        ]);
        setRbacMatrix(m.data);
        setApprovals(a.data);
      } else if (current === "audit") {
        const [l, s] = await Promise.all([
          api.get<typeof auditLogs>("/audit/logs", { params: { limit: 30 } }),
          api.get<typeof suspicious>("/audit/suspicious"),
        ]);
        setAuditLogs(l.data);
        setSuspicious(s.data);
      } else if (current === "promos") {
        const [p, per] = await Promise.all([
          api.get<typeof promos>("/admin/promos"),
          api.get<typeof periods>("/admin/periods"),
        ]);
        setPromos(p.data);
        setPeriods(per.data);
      } else if (current === "ai") {
        const [logs, sum, ct] = await Promise.all([
          api.get<{ logs: typeof aiLogs }>("/ai/logs"),
          api.get<typeof aiSummary>("/ai/summary", { params: { periodKey: "2026-12" } }),
          api.get<typeof crosstab>("/admin/reports/crosstab", { params: { year: 2026 } }),
        ]);
        setAiLogs(logs.data.logs);
        setAiSummary(sum.data);
        setCrosstab(ct.data);
      } else if (current === "system") {
        const [h, j, w, k] = await Promise.all([
          api.get<typeof health>("/admin/system/health"),
          api.get<typeof jobs>("/admin/system/jobs"),
          api.get<{ hooks: typeof webhooks }>("/admin/webhooks"),
          api.get<ApiKeyItem[]>("/auth/api-keys"),
        ]);
        setHealth(h.data);
        setJobs(j.data);
        setWebhooks(w.data.hooks);
        setApiKeys(k.data);
      }
    } catch (err) {
      showErr(err, "Gagal memuat data modul enterprise");
    }
  };

  useEffect(() => {
    void loadTabData(tab);
  }, [tab]);

  const handleCreateRole = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/rbac/roles", { code: newRoleCode.trim(), name: newRoleName.trim() });
      setNewRoleCode("");
      setNewRoleName("");
      setFeedback({ type: "ok", text: "Peran RBAC berhasil ditambahkan." });
      void loadTabData("rbac");
    } catch (err) {
      showErr(err, "Gagal menambah peran");
    }
  };

  const handleDecideApproval = async (id: number, decision: "approved" | "rejected") => {
    try {
      await api.post(`/admin/approvals/${id}/decide`, { decision });
      setFeedback({ type: "ok", text: `Permintaan #${id} telah ${decision}.` });
      void loadTabData("rbac");
    } catch (err) {
      showErr(err, "Gagal memproses persetujuan");
    }
  };

  const handleVerifyChain = async () => {
    try {
      const res = await api.get<typeof chainResult>("/audit/verify-chain");
      setChainResult(res.data);
      setFeedback({
        type: res.data?.valid ? "ok" : "err",
        text: res.data?.valid
          ? `Integritas SHA-256 hash chain VALID (${res.data.checkedCount} entri).`
          : `Peringatan: Hash chain terputus pada entri #${res.data?.brokenId}.`,
      });
    } catch (err) {
      showErr(err, "Gagal memverifikasi hash chain");
    }
  };

  const handleLookupTimeline = async (e: FormEvent) => {
    e.preventDefault();
    if (!timelineCode.trim()) return;
    try {
      const res = await api.get<{ timeline: typeof timelineEvents }>(
        `/audit/timeline/${encodeURIComponent(timelineCode.trim())}`
      );
      setTimelineEvents(res.data.timeline);
    } catch (err) {
      showErr(err, "Kode booking tidak ditemukan");
    }
  };

  const handleCreatePromo = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/admin/promos", {
        code: promoCode.trim().toUpperCase(),
        name: promoName.trim(),
        discountType: "percent",
        discountValue: Number(promoValue) || 10,
        maxUses: 200,
        minNights: 1,
        validFrom: "2026-01-01T00:00:00.000Z",
        validUntil: "2027-12-31T23:59:59.000Z",
      });
      setPromoCode("");
      setPromoName("");
      setFeedback({ type: "ok", text: "Kode promo baru berhasil dibuat." });
      void loadTabData("promos");
    } catch (err) {
      showErr(err, "Gagal membuat promo");
    }
  };

  const handleTogglePromo = async (id: number, current: boolean) => {
    try {
      await api.patch(`/admin/promos/${id}/toggle`, { isActive: !current });
      void loadTabData("promos");
    } catch (err) {
      showErr(err, "Gagal memperbarui status promo");
    }
  };

  const handleClosePeriod = async () => {
    try {
      await api.post("/admin/periods/close", { periodMonth });
      setFeedback({ type: "ok", text: `Periode ${periodMonth} berhasil ditutup (tutup buku).` });
      void loadTabData("promos");
    } catch (err) {
      showErr(err, "Gagal menutup periode");
    }
  };

  const handleReopenPeriod = async (pm: string) => {
    const reason = reopenReason.trim() || "Penyesuaian audit administrasi";
    try {
      await api.post("/admin/periods/reopen", { periodMonth: pm, reason });
      setReopenReason("");
      setFeedback({ type: "ok", text: `Periode ${pm} dibuka kembali.` });
      void loadTabData("promos");
    } catch (err) {
      showErr(err, "Gagal membuka kembali periode");
    }
  };

  const handleRunAiEval = async () => {
    try {
      const res = await api.post<typeof aiEval>("/ai/evaluate");
      setAiEval(res.data);
      setFeedback({
        type: "ok",
        text: `Evaluasi AI selesai: ${res.data?.passedCount}/${res.data?.totalQuestions} (${res.data?.passRatePct}%).`,
      });
    } catch (err) {
      showErr(err, "Gagal menjalankan evaluasi AI");
    }
  };

  const handleFlagAiSummary = async () => {
    if (!aiSummary) return;
    try {
      await api.post("/ai/summary/flag", {
        periodKey: aiSummary.periodKey,
        note: "Ditandai kurang tepat melalui panel admin",
      });
      setFeedback({ type: "ok", text: "Ringkasan AI ditandai untuk evaluasi." });
      void loadTabData("ai");
    } catch (err) {
      showErr(err, "Gagal menandai ringkasan AI");
    }
  };

  const handleEnqueueAndRunJob = async () => {
    try {
      await api.post("/admin/system/jobs", { jobType: "refresh_daily_revenue" });
      await api.post("/admin/system/jobs/run");
      setFeedback({ type: "ok", text: "Background job agregasi harian selesai dijalankan." });
      void loadTabData("system");
    } catch (err) {
      showErr(err, "Gagal menjalankan job");
    }
  };

  const handleCreateWebhook = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/admin/webhooks", { targetUrl: whUrl.trim(), event: whEvent });
      setWhUrl("");
      setFeedback({ type: "ok", text: "Outbound webhook terdaftar." });
      void loadTabData("system");
    } catch (err) {
      showErr(err, "Gagal mendaftarkan webhook");
    }
  };

  const handleCreateApiKey = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post<ApiKeyItem>("/auth/api-keys", { name: keyName.trim() });
      setKeyName("");
      setLatestRawKey(res.data.rawKey ?? null);
      setFeedback({ type: "ok", text: "API Key dibuat. Salin kunci sekarang karena hanya tampil sekali." });
      void loadTabData("system");
    } catch (err) {
      showErr(err, "Gagal membuat API key");
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await api.get<Record<string, unknown>>("/admin/system/backup");
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hostelia-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ type: "ok", text: "Snapshot backup SHA-256 berhasil diunduh." });
    } catch (err) {
      showErr(err, "Gagal mengekspor backup");
    }
  };

  const handlePitrPreview = async () => {
    try {
      const res = await api.post<typeof pitrResult>("/admin/system/pitr-preview", {
        targetTimestamp: new Date().toISOString(),
      });
      setPitrResult(res.data);
      setFeedback({
        type: "ok",
        text: `Simulasi PITR memutar ulang ${res.data?.replayedEvents} peristiwa audit.`,
      });
    } catch (err) {
      showErr(err, "Gagal menjalankan simulasi PITR");
    }
  };

  const navTabs: Array<{ id: EnterpriseTab; label: string; icon: typeof ShieldCheck }> = [
    { id: "rbac", label: "RBAC & Persetujuan", icon: ShieldCheck },
    { id: "audit", label: "Audit & Integritas", icon: FileSearch },
    { id: "promos", label: "Promo & Tutup Periode", icon: Tag },
    { id: "ai", label: "AI & Analitik", icon: Bot },
    { id: "system", label: "Sistem & Backup", icon: Database },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
            Pusat Tata Kelola Enterprise
          </h1>
          <p className="mt-1 text-sm text-[#525252]">
            Kontrol RBAC hierarkis, integritas audit SHA-256, promo & tutup periode, observabilitas AI, serta backup & PITR.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void loadTabData(tab)}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Muat Ulang</span>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
        {navTabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#EFF6FF] text-[#2563EB] font-semibold"
                  : "text-[#525252] hover:bg-[#F8FAFC] hover:text-[#0A0A0A]"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {feedback ? (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-[8px] border px-3.5 py-2.5 text-sm ${
            feedback.type === "err"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
          }`}
        >
          {feedback.type === "err" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {tab === "rbac" ? (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Tambah Peran RBAC Baru</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateRole} className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="Kode peran (mis. auditor)"
                  value={newRoleCode}
                  onChange={(e) => setNewRoleCode(e.target.value)}
                  required
                />
                <Input
                  placeholder="Nama peran (mis. Auditor Internal)"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  required
                />
                <Button type="submit">Simpan Peran</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Matriks Peran & Izin</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs text-[#525252]">
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Nama Peran</th>
                    <th className="px-3 py-2">Izin Efektif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {(rbacMatrix?.roles ?? []).map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono text-xs text-[#0A0A0A]">{r.code}</td>
                      <td className="px-3 py-2 font-medium text-[#0A0A0A]">{r.name}</td>
                      <td className="px-3 py-2 text-xs text-[#525252]">
                        {r.permissionCodes.length > 0 ? r.permissionCodes.join(", ") : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Antrean Persetujuan Reservasi (Maker-Checker)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {approvals.length === 0 ? (
                <p className="text-sm text-[#525252]">Tidak ada pengajuan persetujuan.</p>
              ) : (
                approvals.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#0A0A0A]">
                        #{a.id} · {a.actionType} ({a.status})
                      </p>
                      <p className="text-xs text-[#525252]">{a.reason}</p>
                    </div>
                    {a.status === "pending" ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => void handleDecideApproval(a.id, "approved")}>
                          Setujui
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => void handleDecideApproval(a.id, "rejected")}
                        >
                          Tolak
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "audit" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleVerifyChain()}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Verifikasi Hash-Chain SHA-256</span>
            </Button>
            {chainResult ? (
              <span
                className={`rounded-[6px] border px-3 py-1.5 text-xs font-semibold tabular-nums ${
                  chainResult.valid
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                }`}
              >
                {chainResult.valid
                  ? `VALID · ${chainResult.checkedCount} log terverifikasi`
                  : `TERPUTUS di #${chainResult.brokenId}`}
              </span>
            ) : null}
            {suspicious ? (
              <span className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0A0A0A] tabular-nums">
                Peringatan Anomali: {suspicious.alertCount}
              </span>
            ) : null}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Pelacakan Timeline Dokumen Reservasi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleLookupTimeline} className="flex gap-2">
                <Input
                  placeholder="Masukkan kode booking (mis. HST-20260915-A101)"
                  value={timelineCode}
                  onChange={(e) => setTimelineCode(e.target.value)}
                />
                <Button type="submit" variant="outline">
                  Lacak
                </Button>
              </form>
              {timelineEvents.length > 0 ? (
                <div className="divide-y divide-[#E5E7EB] rounded-[8px] border border-[#E5E7EB]">
                  {timelineEvents.map((ev, i) => (
                    <div key={i} className="px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-[#2563EB]">[{ev.category}]</span>{" "}
                      <span className="font-medium text-[#0A0A0A]">{ev.title}</span> —{" "}
                      <span className="text-[#525252]">{ev.detail}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Log Audit Immutable Terbaru</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-[#525252]">
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Tabel</th>
                    <th className="px-3 py-2">Aksi</th>
                    <th className="px-3 py-2">Hash SHA-256</th>
                    <th className="px-3 py-2">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2">#{log.id}</td>
                      <td className="px-3 py-2 font-medium text-[#0A0A0A]">{log.tableName}</td>
                      <td className="px-3 py-2">{log.action}</td>
                      <td className="px-3 py-2 font-mono text-[#525252]">
                        {log.entryHash.slice(0, 18)}...
                      </td>
                      <td className="px-3 py-2 text-[#525252]">{formatDateTimeId(log.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "promos" ? (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Buat Kode Promo</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreatePromo} className="grid gap-3 sm:grid-cols-4">
                <Input
                  placeholder="Kode (mis. PROMO15)"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  required
                />
                <Input
                  placeholder="Nama promo"
                  value={promoName}
                  onChange={(e) => setPromoName(e.target.value)}
                  required
                />
                <Input
                  type="number"
                  min={1}
                  max={90}
                  placeholder="Diskon (%)"
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  required
                />
                <Button type="submit">Tambah Promo</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Daftar Kode Promo</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs text-[#525252]">
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Nama</th>
                    <th className="px-3 py-2">Nilai</th>
                    <th className="px-3 py-2">Kuota</th>
                    <th className="px-3 py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                  {promos.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-mono font-semibold text-[#0A0A0A]">{p.code}</td>
                      <td className="px-3 py-2">{p.name}</td>
                      <td className="px-3 py-2">
                        {p.discountType === "percent" ? `${p.discountValue}%` : formatRupiah(p.discountValue)}
                      </td>
                      <td className="px-3 py-2">
                        {p.usedCount} / {p.maxUses}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          size="sm"
                          variant={p.isActive ? "outline" : "primary"}
                          onClick={() => void handleTogglePromo(p.id, p.isActive)}
                        >
                          {p.isActive ? "Aktif (Nonaktifkan)" : "Nonaktif (Aktifkan)"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#2563EB]" />
                <span>Tutup Periode Pembukuan (Closed Period)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Input
                  type="month"
                  className="max-w-[200px]"
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                />
                <Button type="button" onClick={() => void handleClosePeriod()}>
                  Tutup Periode
                </Button>
                <Input
                  placeholder="Alasan pembukaan kembali (opsional)"
                  className="max-w-[280px]"
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                />
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {periods.map((per) => (
                  <div key={per.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium tabular-nums">
                      {per.periodMonth} —{" "}
                      <span className={per.isLocked ? "text-[#B91C1C]" : "text-[#15803D]"}>
                        {per.isLocked ? "Terkunci" : "Terbuka"}
                      </span>
                    </span>
                    {per.isLocked ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleReopenPeriod(per.periodMonth)}
                      >
                        Buka Kembali
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "ai" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleRunAiEval()}>
              <Play className="h-4 w-4" />
              <span>Jalankan Evaluasi 20 Soal AI</span>
            </Button>
            {aiEval ? (
              <span className="rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-xs font-semibold text-[#15803D] tabular-nums">
                Skor Evaluasi: {aiEval.passedCount}/{aiEval.totalQuestions} ({aiEval.passRatePct}%)
              </span>
            ) : null}
          </div>

          {aiSummary ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="text-base font-semibold">
                  Ringkasan AI Periode {aiSummary.periodKey} ({aiSummary.cached ? "Cache" : "Baru"})
                </CardTitle>
                <Button size="sm" variant="outline" onClick={() => void handleFlagAiSummary()}>
                  {aiSummary.flaggedInaccurate ? "Sudah Ditandai" : "Tandai Kurang Tepat"}
                </Button>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-[#0A0A0A]">{aiSummary.summaryText}</p>
              </CardContent>
            </Card>
          ) : null}

          {crosstab ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Cross-Tab Pendapatan Kamar Tahun {crosstab.year}
                </CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-[#525252]">
                      <th className="px-3 py-2">Kamar</th>
                      <th className="px-3 py-2 text-right">Total Tahunan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {crosstab.rows.map((row) => (
                      <tr key={row.roomId}>
                        <td className="px-3 py-2 font-medium text-[#0A0A0A]">
                          #{row.roomNumber} · {row.roomName}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatRupiah(row.yearTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Log Panggilan AI (PII Termasker)</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-[#525252]">
                    <th className="px-3 py-2">Model</th>
                    <th className="px-3 py-2">Prompt (Masked)</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Latensi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                  {aiLogs.slice(0, 20).map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 font-mono">{l.model}</td>
                      <td className="px-3 py-2 max-w-[360px] truncate">{l.promptMasked}</td>
                      <td className="px-3 py-2">{l.status}</td>
                      <td className="px-3 py-2 text-right">{l.latencyMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "system" ? (
        <div className="space-y-5">
          {health ? (
            <div className="grid gap-4 sm:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs text-[#525252]">Status Sistem</p>
                <p className="mt-1 text-lg font-bold text-[#15803D]">{health.status.toUpperCase()}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-[#525252]">Memori RSS</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{health.memoryRssMb} MB</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-[#525252]">Sesi Aktif</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{health.activeSessions}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-[#525252]">Antrean Job / Email</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {health.queues.queuedJobs} / {health.queues.pendingEmails}
                </p>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#2563EB]" />
                <span>Backup Snapshot, PITR & Background Jobs</span>
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void handleDownloadBackup()}>
                  <Download className="h-4 w-4" />
                  <span>Unduh Snapshot Backup</span>
                </Button>
                <Button size="sm" variant="outline" onClick={() => void handlePitrPreview()}>
                  <span>Simulasi PITR</span>
                </Button>
                <Button size="sm" variant="outline" onClick={() => void handleEnqueueAndRunJob()}>
                  <span>Jalankan Job Harian</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {pitrResult ? (
                <div className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 tabular-nums">
                  PITR Timestamp: {formatDateTimeId(pitrResult.targetTimestamp)} · Event direplay:{" "}
                  <b>{pitrResult.replayedEvents}</b> · Entitas direkonstruksi:{" "}
                  <b>{pitrResult.entitiesReconstructed}</b>
                </div>
              ) : null}
              <p className="font-semibold text-[#0A0A0A]">Riwayat Background Jobs ({jobs.length})</p>
              <div className="divide-y divide-[#E5E7EB]">
                {jobs.slice(0, 8).map((j) => (
                  <div key={j.id} className="flex justify-between py-1.5 tabular-nums">
                    <span>
                      #{j.id} · {j.jobType}
                    </span>
                    <span className="font-medium text-[#525252]">{j.status}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#2563EB]" />
                <span>API Keys & Outbound Webhooks</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateApiKey} className="flex gap-2">
                <Input
                  placeholder="Nama API Key baru (mis. Integrasi Akuntansi)"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  required
                />
                <Button type="submit">Buat API Key</Button>
              </form>
              {latestRawKey ? (
                <div className="rounded-[8px] border border-[#BBF7D0] bg-[#F0FDF4] p-3 font-mono text-xs text-[#15803D] break-all">
                  API Key Baru: {latestRawKey}
                </div>
              ) : null}
              <div className="text-xs text-[#525252]">
                Total API Key tersimpan: <b className="tabular-nums">{apiKeys.length}</b>
              </div>

              <form onSubmit={handleCreateWebhook} className="grid gap-2 border-t border-[#E5E7EB] pt-4 sm:grid-cols-3">
                <Input
                  type="url"
                  placeholder="https://webhook.tujuan.id/hook"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  required
                />
                <Input
                  value={whEvent}
                  onChange={(e) => setWhEvent(e.target.value)}
                  placeholder="Event (mis. payment.paid)"
                  required
                />
                <Button type="submit" variant="outline">
                  Tambah Webhook
                </Button>
              </form>
              <div className="text-xs text-[#525252]">
                Webhook aktif terdaftar: <b className="tabular-nums">{webhooks.length}</b>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export default AdminEnterprisePage;
