import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, Printer } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  useResendETicketEmail,
  useReservationDetail,
} from "@/hooks/useReservations";
import { ApiError } from "@/lib/api";
import {
  formatDateId,
  formatDateTimeId,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";

export function InvoicePage() {
  const { bookingCode } = useParams<{ bookingCode: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError, error } = useReservationDetail(bookingCode);
  const resendEmail = useResendETicketEmail();
  const [emailFeedback, setEmailFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[780px] px-4 py-8 sm:px-6">
        <SkeletonBox className="mb-4 h-10 w-36" />
        <Card className="space-y-4 p-8">
          <SkeletonBox className="h-8 w-44" />
          <SkeletonBox className="h-24 w-full" />
          <SkeletonBox className="h-32 w-full" />
        </Card>
      </div>
    );
  }

  if (isError || !data) {
    const msg =
      error instanceof ApiError || error instanceof Error
        ? error.message
        : "Invoice tidak ditemukan";

    return (
      <div className="mx-auto max-w-[600px] px-4 py-12 sm:px-6">
        <Card className="flex flex-col items-center gap-4 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-[#B91C1C]" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-[#0A0A0A]">{msg}</h1>
          <Link
            to="/my-reservations"
            className={buttonVariants({ variant: "outline" })}
          >
            Riwayat
          </Link>
        </Card>
      </div>
    );
  }

  const { reservation, room, user, latestPayment, hostelSettings } = data;
  const hostelName = hostelSettings?.hostelName ?? "HOSTELIA";
  const hostelAddress =
    hostelSettings?.address ?? "Jl. Diponegoro No. 48, Bandung";
  const hostelPhone = hostelSettings?.phone ?? "022-87654321";
  const hostelEmail = hostelSettings?.email ?? "halo@hostelia.id";
  const checkinTime = hostelSettings?.checkinTime ?? "14:00";
  const checkoutTime = hostelSettings?.checkoutTime ?? "12:00";
  const canSendEmail = ["confirmed", "checked_in", "completed"].includes(
    reservation.status,
  );

  const handleSendEmail = async () => {
    setEmailFeedback(null);
    try {
      const result = await resendEmail.mutateAsync(reservation.bookingCode);
      setEmailFeedback({
        type: "success",
        text: result.delivered
          ? `E-tiket dikirim ke ${result.sentTo}`
          : `E-tiket dicatat untuk ${result.sentTo} (Mode Dev)`,
      });
    } catch (err) {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal mengirim e-tiket";
      setEmailFeedback({ type: "error", text: message });
    }
  };

  return (
    <div className="mx-auto max-w-[780px] px-4 py-6 sm:px-6 sm:py-8">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate("/my-reservations")}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali</span>
        </Button>

        <div className="flex items-center gap-2">
          {canSendEmail ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={resendEmail.isPending}
              onClick={() => void handleSendEmail()}
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>Kirim Email</span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Cetak</span>
          </Button>
        </div>
      </div>

      {emailFeedback ? (
        <div
          role={emailFeedback.type === "error" ? "alert" : "status"}
          className={
            emailFeedback.type === "error"
              ? "no-print mb-4 flex items-center gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#B91C1C]"
              : "no-print mb-4 flex items-center gap-2 rounded-[8px] border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-sm text-[#15803D]"
          }
        >
          {emailFeedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{emailFeedback.text}</span>
        </div>
      ) : null}

      <Card className="print-invoice-card bg-[#FFFFFF] p-6 sm:p-10">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E7EB] pb-6 sm:flex-row sm:items-start">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-[#0A0A0A]">
              <span>{hostelName}</span>
              <span
                className="h-2.5 w-2.5 rounded-full bg-[#2563EB]"
                aria-hidden="true"
              />
            </div>
            <p className="text-xs text-[#525252]">{hostelAddress}</p>
            <p className="text-xs text-[#525252] tabular-nums">
              {hostelPhone} · {hostelEmail}
            </p>
          </div>

          <div className="space-y-1.5 sm:text-right">
            <p className="text-xs font-semibold tracking-widest text-[#525252] uppercase">
              INVOICE
            </p>
            <p className="text-base font-bold text-[#0A0A0A] tabular-nums">
              {reservation.bookingCode}
            </p>
            <div className="sm:flex sm:justify-end">
              <StatusBadge status={reservation.status} />
            </div>
          </div>
        </div>

        {/* Meta Grid */}
        <div className="grid gap-6 border-b border-[#E5E7EB] py-6 text-sm sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#525252] uppercase">
              Tamu
            </p>
            <p className="font-semibold text-[#0A0A0A]">{user.name}</p>
            <p className="text-xs text-[#525252]">{user.email}</p>
            {user.phone ? (
              <p className="text-xs text-[#525252] tabular-nums">
                {user.phone}
              </p>
            ) : null}
          </div>

          <div className="space-y-1 sm:text-right">
            <p className="text-xs font-semibold text-[#525252] uppercase">
              Pembayaran
            </p>
            <p className="text-xs text-[#0A0A0A] tabular-nums">
              Order: {latestPayment?.orderId ?? "-"}
            </p>
            <p className="text-xs text-[#525252]">
              Metode: {formatPaymentMethod(latestPayment?.paymentMethod)}
            </p>
            <p className="text-xs text-[#525252] tabular-nums">
              Tanggal:{" "}
              {latestPayment?.paidAt
                ? formatDateTimeId(latestPayment.paidAt)
                : formatDateTimeId(reservation.createdAt)}
            </p>
          </div>
        </div>

        {/* Stay Info */}
        <div className="grid grid-cols-2 gap-4 border-b border-[#E5E7EB] py-5 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-[#525252]">Check-in</p>
            <p className="font-medium text-[#0A0A0A] tabular-nums">
              {formatDateId(reservation.checkIn)}
            </p>
            <p className="text-xs text-[#525252] tabular-nums">{checkinTime}</p>
          </div>
          <div>
            <p className="text-xs text-[#525252]">Check-out</p>
            <p className="font-medium text-[#0A0A0A] tabular-nums">
              {formatDateId(reservation.checkOut)}
            </p>
            <p className="text-xs text-[#525252] tabular-nums">{checkoutTime}</p>
          </div>
          <div>
            <p className="text-xs text-[#525252]">Durasi</p>
            <p className="font-medium text-[#0A0A0A] tabular-nums">
              {reservation.totalNights} Malam
            </p>
          </div>
          <div>
            <p className="text-xs text-[#525252]">Tamu</p>
            <p className="font-medium text-[#0A0A0A] tabular-nums">
              {reservation.guestCount} Orang
            </p>
          </div>
        </div>

        {/* Line Item Table */}
        <div className="overflow-x-auto py-6">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs font-semibold text-[#525252]">
                <th className="px-3 py-2.5">Kamar</th>
                <th className="px-3 py-2.5 text-right">Harga</th>
                <th className="px-3 py-2.5 text-right">Malam</th>
                <th className="px-3 py-2.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-b border-[#E5E7EB]">
                <td className="px-3 py-3.5 font-medium text-[#0A0A0A]">
                  {room.name}{" "}
                  <span className="text-xs text-[#525252]">
                    (#{room.roomNumber})
                  </span>
                </td>
                <td className="px-3 py-3.5 text-right text-[#525252]">
                  {formatRupiah(reservation.roomPrice)}
                </td>
                <td className="px-3 py-3.5 text-right text-[#525252]">
                  {reservation.totalNights}
                </td>
                <td className="px-3 py-3.5 text-right font-semibold text-[#0A0A0A]">
                  {formatRupiah(reservation.totalPrice)}
                </td>
              </tr>
            </tbody>
            <tfoot className="tabular-nums">
              <tr>
                <td
                  colSpan={3}
                  className="px-3 pt-4 text-right text-sm font-semibold text-[#0A0A0A]"
                >
                  Total
                </td>
                <td className="px-3 pt-4 text-right text-lg font-bold text-[#0A0A0A]">
                  {formatRupiah(reservation.totalPrice)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {reservation.notes ? (
          <div className="border-t border-[#E5E7EB] pt-4 text-xs text-[#525252]">
            Catatan: {reservation.notes}
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4 text-xs text-[#525252]">
          <span>© 2026 {hostelName}</span>
          <span className="tabular-nums">
            ID: {latestPayment?.transactionId ?? reservation.bookingCode}
          </span>
        </div>
      </Card>
    </div>
  );
}
