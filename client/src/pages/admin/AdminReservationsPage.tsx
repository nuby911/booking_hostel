import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { FileText, LogIn, LogOut, Search } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminModal";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useAdminReservations,
  useCheckinReservation,
  useCheckoutReservation,
} from "@/hooks/useAdmin";
import { ApiError } from "@/lib/api";
import { formatDateId, formatRupiah } from "@/lib/format";
import type { AdminReservationItem, ReservationStatus } from "@/types";

const STATUS_OPTIONS: Array<{ value: ReservationStatus | ""; label: string }> = [
  { value: "", label: "Semua" },
  { value: "pending_payment", label: "Menunggu" },
  { value: "confirmed", label: "Lunas" },
  { value: "checked_in", label: "Menginap" },
  { value: "completed", label: "Selesai" },
  { value: "cancelled", label: "Batal" },
  { value: "expired", label: "Expired" },
];

export function AdminReservationsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ReservationStatus | "">("");
  const [actionError, setActionError] = useState<string | null>(null);

  const [checkinTarget, setCheckinTarget] =
    useState<AdminReservationItem | null>(null);
  const [identityNumber, setIdentityNumber] = useState("");
  const [checkinError, setCheckinError] = useState<string | null>(null);

  const { data: items, isLoading, isError, refetch } = useAdminReservations({
    status,
    search,
  });
  const checkinMutation = useCheckinReservation();
  const checkoutMutation = useCheckoutReservation();

  const handleCheckinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!checkinTarget) return;
    setCheckinError(null);
    try {
      await checkinMutation.mutateAsync({
        id: checkinTarget.id,
        identityNumber: identityNumber.trim(),
      });
      setCheckinTarget(null);
      setIdentityNumber("");
    } catch (err) {
      setCheckinError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal check-in",
      );
    }
  };

  const handleCheckout = async (item: AdminReservationItem) => {
    setActionError(null);
    if (!window.confirm(`Proses check-out untuk ${item.bookingCode}?`)) return;
    try {
      await checkoutMutation.mutateAsync(item.id);
    } catch (err) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal check-out",
      );
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
        Reservasi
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
            placeholder="Kode / Nama tamu"
            className="pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ReservationStatus | "")}
          aria-label="Status"
          className="h-11 rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none sm:w-44 lg:h-10"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          {actionError}
        </div>
      ) : null}

      {isLoading ? (
        <Card className="space-y-3 p-5">
          <SkeletonBox className="h-12 w-full" />
          <SkeletonBox className="h-12 w-full" />
          <SkeletonBox className="h-12 w-full" />
        </Card>
      ) : isError || !items ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-[#0A0A0A]">Gagal memuat reservasi</p>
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
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs font-semibold text-[#525252]">
                  <th className="px-5 py-3">Kode</th>
                  <th className="px-4 py-3">Tamu</th>
                  <th className="px-4 py-3">Kamar</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3 font-medium text-[#0A0A0A]">
                      {item.bookingCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0A0A0A]">
                        {item.user.name}
                      </p>
                      {item.identityNumber ? (
                        <p className="text-[11px] text-[#525252]">
                          ID: {item.identityNumber}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[#525252]">
                      #{item.room.roomNumber} · {item.room.name}
                    </td>
                    <td className="px-4 py-3 text-[#525252]">
                      {formatDateId(item.checkIn)} –{" "}
                      {formatDateId(item.checkOut)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0A0A0A]">
                      {formatRupiah(item.totalPrice)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.status === "confirmed" ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setCheckinError(null);
                              setIdentityNumber(item.identityNumber ?? "");
                              setCheckinTarget(item);
                            }}
                          >
                            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Check-in</span>
                          </Button>
                        ) : null}
                        {item.status === "checked_in" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={checkoutMutation.isPending}
                            onClick={() => void handleCheckout(item)}
                          >
                            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Check-out</span>
                          </Button>
                        ) : null}
                        <Link
                          to={`/invoice/${encodeURIComponent(item.bookingCode)}`}
                          className={buttonVariants({
                            variant: "ghost",
                            size: "sm",
                          })}
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Invoice</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-[#E5E7EB] md:hidden">
            {items.map((item) => (
              <div key={item.id} className="space-y-2.5 p-4 text-sm tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#525252]">
                    {item.bookingCode}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#0A0A0A]">
                    {item.user.name}
                  </span>
                  <span className="font-bold text-[#0A0A0A]">
                    {formatRupiah(item.totalPrice)}
                  </span>
                </div>
                <p className="text-xs text-[#525252]">
                  #{item.room.roomNumber} {item.room.name} ·{" "}
                  {formatDateId(item.checkIn)} – {formatDateId(item.checkOut)}
                </p>
                {item.identityNumber ? (
                  <p className="text-[11px] text-[#525252]">
                    ID: {item.identityNumber}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  {item.status === "confirmed" ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setCheckinError(null);
                        setIdentityNumber(item.identityNumber ?? "");
                        setCheckinTarget(item);
                      }}
                    >
                      Check-in
                    </Button>
                  ) : null}
                  {item.status === "checked_in" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={checkoutMutation.isPending}
                      onClick={() => void handleCheckout(item)}
                    >
                      Check-out
                    </Button>
                  ) : null}
                  <Link
                    to={`/invoice/${encodeURIComponent(item.bookingCode)}`}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Invoice
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Check-in Modal */}
      <AdminModal
        open={Boolean(checkinTarget)}
        title="Check-in"
        onClose={() => setCheckinTarget(null)}
        maxWidthClass="max-w-[420px]"
      >
        {checkinTarget ? (
          <form
            onSubmit={(e) => void handleCheckinSubmit(e)}
            className="space-y-4"
          >
            <div className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs tabular-nums">
              <p className="font-semibold text-[#0A0A0A]">
                {checkinTarget.user.name}
              </p>
              <p className="text-[#525252]">
                {checkinTarget.bookingCode} · #{checkinTarget.room.roomNumber}{" "}
                {checkinTarget.room.name}
              </p>
            </div>

            {checkinError ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
              >
                {checkinError}
              </div>
            ) : null}

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                No. KTP / ID
              </label>
              <Input
                required
                minLength={4}
                maxLength={50}
                value={identityNumber}
                onChange={(e) => setIdentityNumber(e.target.value)}
                placeholder="3273xxxxxxxxxxxx"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCheckinTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" isLoading={checkinMutation.isPending}>
                Simpan
              </Button>
            </div>
          </form>
        ) : null}
      </AdminModal>
    </div>
  );
}
