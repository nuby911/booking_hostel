import { Link } from "react-router-dom";
import { RevenueChart } from "@/components/admin/RevenueChart";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAdminDashboard } from "@/hooks/useAdmin";
import { formatDateId, formatRupiah } from "@/lib/format";

export function AdminDashboardPage() {
  const { data, isLoading, isError, refetch } = useAdminDashboard();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonBox className="h-8 w-36" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-2 p-5">
              <SkeletonBox className="h-4 w-20" />
              <SkeletonBox className="h-7 w-24" />
            </Card>
          ))}
        </div>
        <Card className="p-5">
          <SkeletonBox className="h-52 w-full" />
        </Card>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <p className="text-sm font-medium text-[#0A0A0A]">
          Gagal memuat dashboard
        </p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Coba Lagi
        </Button>
      </Card>
    );
  }

  const kpiCards = [
    { label: "Total Kamar", value: String(data.kpi.totalRooms) },
    { label: "Terisi", value: String(data.kpi.occupiedToday) },
    { label: "Reservasi", value: String(data.kpi.activeReservations) },
    { label: "Pendapatan", value: formatRupiah(data.kpi.monthlyRevenue) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
          Dashboard
        </h1>
        <Link
          to="/admin/reports"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Laporan
        </Link>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpiCards.map((item) => (
          <Card key={item.label} className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#525252]">{item.label}</p>
            <p className="mt-2 truncate text-xl font-bold text-[#0A0A0A] tabular-nums sm:text-2xl">
              {item.value}
            </p>
          </Card>
        ))}
      </div>

      {/* Revenue Chart */}
      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold text-[#0A0A0A]">
          Pendapatan
        </h2>
        <RevenueChart data={data.revenueChart} />
      </Card>

      {/* Recent Reservations */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <h2 className="text-base font-semibold text-[#0A0A0A]">
            Reservasi Terbaru
          </h2>
          <Link
            to="/admin/reservations"
            className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
          >
            Lihat Semua
          </Link>
        </div>

        {data.recentReservations.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#525252]">
            Belum ada data
          </p>
        ) : (
          <>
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
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                  {data.recentReservations.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3 font-medium text-[#0A0A0A]">
                        {r.bookingCode}
                      </td>
                      <td className="px-4 py-3 text-[#0A0A0A]">{r.guestName}</td>
                      <td className="px-4 py-3 text-[#525252]">
                        {r.roomNumber} · {r.roomName}
                      </td>
                      <td className="px-4 py-3 text-[#525252]">
                        {formatDateId(r.checkIn)} – {formatDateId(r.checkOut)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#0A0A0A]">
                        {formatRupiah(r.totalPrice)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {data.recentReservations.map((r) => (
                <div key={r.id} className="space-y-1.5 p-4 text-sm tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#525252]">
                      {r.bookingCode}
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-[#0A0A0A]">
                      {r.guestName}
                    </span>
                    <span className="font-bold text-[#0A0A0A]">
                      {formatRupiah(r.totalPrice)}
                    </span>
                  </div>
                  <p className="text-xs text-[#525252]">
                    {r.roomNumber} · {r.roomName} · {formatDateId(r.checkIn)}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
