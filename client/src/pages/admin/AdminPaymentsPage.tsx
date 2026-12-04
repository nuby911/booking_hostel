import { useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAdminPayments } from "@/hooks/useAdmin";
import { useSyncPayment } from "@/hooks/useReservations";
import { ApiError } from "@/lib/api";
import {
  formatDateTimeId,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import type { PaymentStatus } from "@/types";

const PAYMENT_STATUS_OPTIONS: Array<{ value: PaymentStatus | ""; label: string }> = [
  { value: "", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "paid", label: "Lunas" },
  { value: "failed", label: "Batal" },
  { value: "expired", label: "Expired" },
];

export function AdminPaymentsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PaymentStatus | "">("");
  const [syncingOrder, setSyncingOrder] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const { data: items, isLoading, isError, refetch } = useAdminPayments({
    status,
    search,
  });
  const syncMutation = useSyncPayment();

  const handleSync = async (orderId: string) => {
    setNotice(null);
    setSyncingOrder(orderId);
    try {
      const res = await syncMutation.mutateAsync(orderId);
      await refetch();
      setNotice({
        type: "ok",
        text: `${orderId}: ${res.paymentStatus.toUpperCase()}`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Gagal sinkronisasi",
      });
    } finally {
      setSyncingOrder(null);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
        Pembayaran
      </h1>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order ID / Kode / Tamu"
            className="pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as PaymentStatus | "")}
          aria-label="Status"
          className="h-11 rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none sm:w-44 lg:h-10"
        >
          {PAYMENT_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {notice ? (
        <div
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-[8px] border px-4 py-3 text-sm ${
            notice.type === "err"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {isLoading ? (
        <Card className="space-y-3 p-5">
          <SkeletonBox className="h-12 w-full" />
          <SkeletonBox className="h-12 w-full" />
        </Card>
      ) : isError || !items ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-[#0A0A0A]">Gagal memuat pembayaran</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[#525252]">
          Belum ada data
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs font-semibold text-[#525252]">
                  <th className="px-5 py-3">Order ID</th>
                  <th className="px-4 py-3">Tamu</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3">
                      <p className="font-medium text-[#0A0A0A]">{p.orderId}</p>
                      <p className="text-[11px] text-[#525252]">
                        {p.bookingCode}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#0A0A0A]">{p.guestName}</td>
                    <td className="px-4 py-3 text-[#525252]">
                      {formatPaymentMethod(p.paymentMethod)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0A0A0A]">
                      {formatRupiah(p.amount)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#525252]">
                      {formatDateTimeId(p.paidAt ?? p.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={p.status === "refunded" ? "cancelled" : p.status}
                        label={p.status === "refunded" ? "Refund" : undefined}
                      />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={syncingOrder === p.orderId}
                        onClick={() => void handleSync(p.orderId)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sync</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-[#E5E7EB] md:hidden">
            {items.map((p) => (
              <div key={p.id} className="space-y-2 p-4 text-sm tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-[#525252]">
                    {p.orderId}
                  </span>
                  <StatusBadge
                    status={p.status === "refunded" ? "cancelled" : p.status}
                    label={p.status === "refunded" ? "Refund" : undefined}
                  />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#0A0A0A]">
                    {p.guestName}
                  </span>
                  <span className="font-bold text-[#0A0A0A]">
                    {formatRupiah(p.amount)}
                  </span>
                </div>
                <p className="text-xs text-[#525252]">
                  {formatPaymentMethod(p.paymentMethod)} ·{" "}
                  {formatDateTimeId(p.paidAt ?? p.createdAt)}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={syncingOrder === p.orderId}
                  onClick={() => void handleSync(p.orderId)}
                >
                  Sync
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
