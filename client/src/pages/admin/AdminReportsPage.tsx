import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAdminReports } from "@/hooks/useAdmin";
import {
  formatDateId,
  formatDateTimeId,
  formatPaymentMethod,
  formatRupiah,
  toDateInputValue,
} from "@/lib/format";

function getDefaultFrom(): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  return toDateInputValue(d);
}

function escapeCsv(val: string | number): string {
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminReportsPage() {
  const [from, setFrom] = useState(getDefaultFrom);
  const [to, setTo] = useState(() => toDateInputValue(new Date()));

  const { data, isLoading, isError, refetch } = useAdminReports({ from, to });

  const handleExportCsv = () => {
    if (!data) return;
    const header = [
      "Order ID",
      "Kode Booking",
      "Tamu",
      "Kamar",
      "Check-in",
      "Check-out",
      "Malam",
      "Metode",
      "Nominal",
      "Waktu Bayar",
    ];
    const rows = data.transactions.map((t) => [
      t.orderId,
      t.bookingCode,
      t.guestName,
      `${t.roomNumber} - ${t.roomName}`,
      t.checkIn,
      t.checkOut,
      t.totalNights,
      formatPaymentMethod(t.paymentMethod),
      t.amount,
      formatDateTimeId(t.paidAt),
    ]);

    const csv =
      "\uFEFF" +
      [header, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `laporan-hostelia-${from}-sd-${to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
          Laporan
        </h1>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!data}
            onClick={handleExportCsv}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Cetak</span>
          </Button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden border-b border-[#E5E7EB] pb-4 print:block">
        <p className="text-lg font-bold text-[#0A0A0A]">HOSTELIA · Laporan</p>
        <p className="text-xs text-[#525252] tabular-nums">
          {formatDateId(from)} – {formatDateId(to)}
        </p>
      </div>

      <div className="no-print grid max-w-[420px] grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#525252]">Dari</label>
          <Input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#525252]">Sampai</label>
          <Input
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="space-y-2 p-5">
              <SkeletonBox className="h-4 w-24" />
              <SkeletonBox className="h-7 w-32" />
            </Card>
          ))}
        </div>
      ) : isError || !data ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-[#0A0A0A]">Gagal memuat laporan</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-xs font-medium text-[#525252]">Pendapatan</p>
              <p className="mt-2 text-2xl font-bold text-[#0A0A0A] tabular-nums">
                {formatRupiah(data.summary.totalRevenue)}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#525252]">Reservasi</p>
              <p className="mt-2 text-2xl font-bold text-[#0A0A0A] tabular-nums">
                {data.summary.totalReservations}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#525252]">Okupansi</p>
              <p className="mt-2 text-2xl font-bold text-[#0A0A0A] tabular-nums">
                {data.summary.occupancyRate}%
              </p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-[#E5E7EB] px-5 py-4">
              <h2 className="text-base font-semibold text-[#0A0A0A]">
                Transaksi Lunas ({data.transactions.length})
              </h2>
            </div>

            {data.transactions.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#525252]">
                Belum ada data
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs font-semibold text-[#525252]">
                      <th className="px-5 py-3">Kode</th>
                      <th className="px-4 py-3">Tamu</th>
                      <th className="px-4 py-3">Kamar</th>
                      <th className="px-4 py-3">Metode</th>
                      <th className="px-4 py-3">Tanggal Bayar</th>
                      <th className="px-5 py-3 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                    {data.transactions.map((t) => (
                      <tr key={t.orderId}>
                        <td className="px-5 py-3 font-medium text-[#0A0A0A]">
                          {t.bookingCode}
                        </td>
                        <td className="px-4 py-3 text-[#0A0A0A]">
                          {t.guestName}
                        </td>
                        <td className="px-4 py-3 text-[#525252]">
                          #{t.roomNumber} · {t.roomName}
                        </td>
                        <td className="px-4 py-3 text-[#525252]">
                          {formatPaymentMethod(t.paymentMethod)}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#525252]">
                          {formatDateTimeId(t.paidAt)}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold text-[#0A0A0A]">
                          {formatRupiah(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-[#E5E7EB] bg-[#F8FAFC] tabular-nums">
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-3 text-right text-sm font-semibold text-[#0A0A0A]"
                      >
                        Total
                      </td>
                      <td className="px-5 py-3 text-right text-base font-bold text-[#0A0A0A]">
                        {formatRupiah(data.summary.totalRevenue)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
