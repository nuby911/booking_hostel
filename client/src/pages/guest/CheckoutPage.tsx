import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  RefreshCw,
  Users,
} from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  useCancelReservation,
  usePayReservation,
  useReservationDetail,
  useSyncPayment,
} from "@/hooks/useReservations";
import { ApiError } from "@/lib/api";
import {
  formatDateId,
  formatDateTimeId,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import { openSnapPayment } from "@/lib/midtrans";
import { cn } from "@/lib/utils";

interface CheckoutLocationState {
  initialPayment?: {
    orderId: string;
    snapToken: string | null;
    paymentUrl: string | null;
    expiredAt: string | null;
  };
}

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return "00:00";
  const totalSeconds = Math.floor(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function CheckoutPage() {
  const { bookingCode } = useParams<{ bookingCode: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state ?? null) as CheckoutLocationState | null;

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useReservationDetail(bookingCode);

  const payMutation = usePayReservation();
  const syncMutation = useSyncPayment();
  const cancelMutation = useCancelReservation();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isOpeningSnap, setIsOpeningSnap] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const reservation = data?.reservation;
  const room = data?.room;
  const latestPayment = data?.latestPayment;

  const expiresAtMs = reservation ? new Date(reservation.expiresAt).getTime() : 0;
  const remainingMs = reservation ? Math.max(0, expiresAtMs - nowMs) : 0;
  const isLocallyExpired =
    reservation?.status === "pending_payment" && remainingMs <= 0;
  const displayStatus = isLocallyExpired ? "expired" : reservation?.status;

  useEffect(() => {
    if (reservation?.status !== "pending_payment") return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      const next = Date.now();
      setNowMs(next);
      if (next >= expiresAtMs) {
        window.clearInterval(timer);
        void refetch();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [reservation?.status, expiresAtMs, refetch]);

  const activeOrderId =
    latestPayment?.orderId ?? navState?.initialPayment?.orderId ?? null;
  const activePaymentUrl =
    fallbackUrl ??
    latestPayment?.paymentUrl ??
    navState?.initialPayment?.paymentUrl ??
    null;

  const handleSync = async (orderIdToSync?: string, silent = false) => {
    const targetOrderId = orderIdToSync ?? activeOrderId;
    if (!targetOrderId) return;
    if (!silent) setFeedback(null);

    try {
      const res = await syncMutation.mutateAsync(targetOrderId);
      await refetch();

      if (res.paymentStatus === "paid") {
        setFeedback({ type: "success", text: "Pembayaran terverifikasi" });
      } else if (res.paymentStatus === "expired") {
        setFeedback({ type: "error", text: "Batas waktu pembayaran berakhir" });
      } else if (res.paymentStatus === "failed") {
        setFeedback({ type: "error", text: "Pembayaran gagal atau dibatalkan" });
      } else if (!silent) {
        setFeedback({ type: "info", text: "Menunggu pembayaran" });
      }
    } catch (err) {
      if (!silent) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Gagal memeriksa status";
        setFeedback({ type: "error", text: msg });
      }
    }
  };

  const handlePayNow = async () => {
    if (!reservation) return;
    setFeedback(null);
    setFallbackUrl(null);
    setIsOpeningSnap(true);

    try {
      let snapToken =
        latestPayment?.status === "pending"
          ? latestPayment.snapToken
          : navState?.initialPayment?.snapToken ?? null;
      let orderId = activeOrderId;
      let paymentUrl = activePaymentUrl;

      if (!snapToken || !orderId) {
        const freshPayment = await payMutation.mutateAsync(reservation.id);
        snapToken = freshPayment.snapToken;
        orderId = freshPayment.orderId;
        paymentUrl = freshPayment.paymentUrl;
      }

      if (!snapToken) {
        if (paymentUrl) {
          setFallbackUrl(paymentUrl);
          setFeedback({
            type: "info",
            text: "Gunakan tautan pembayaran langsung di bawah",
          });
        } else {
          setFeedback({ type: "error", text: "Token pembayaran tidak tersedia" });
        }
        return;
      }

      try {
        await openSnapPayment(snapToken, {
          onSuccess: () => {
            void handleSync(orderId ?? undefined);
          },
          onPending: () => {
            void handleSync(orderId ?? undefined);
          },
          onError: () => {
            setFeedback({ type: "error", text: "Pembayaran gagal diproses" });
            void handleSync(orderId ?? undefined, true);
          },
          onClose: () => {
            void handleSync(orderId ?? undefined, true);
          },
        });
      } catch (snapErr) {
        if (paymentUrl) {
          setFallbackUrl(paymentUrl);
          setFeedback({
            type: "info",
            text: "Popup tidak terbuka. Lanjutkan lewat tautan di bawah.",
          });
        } else {
          const msg =
            snapErr instanceof Error
              ? snapErr.message
              : "Gagal membuka popup pembayaran";
          setFeedback({ type: "error", text: msg });
        }
      }
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal memuat pembayaran";
      setFeedback({ type: "error", text: msg });
    } finally {
      setIsOpeningSnap(false);
    }
  };

  const handleCancel = async () => {
    if (!reservation) return;
    setFeedback(null);
    try {
      await cancelMutation.mutateAsync(reservation.id);
      setConfirmCancel(false);
      await refetch();
      setFeedback({ type: "info", text: "Reservasi dibatalkan" });
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal membatalkan reservasi";
      setFeedback({ type: "error", text: msg });
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[960px] px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonBox className="mb-6 h-8 w-44" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="space-y-4 p-6 lg:col-span-2">
            <SkeletonBox className="h-24 w-full" />
            <SkeletonBox className="h-5 w-48" />
            <SkeletonBox className="h-5 w-64" />
          </Card>
          <Card className="space-y-4 p-6">
            <SkeletonBox className="h-6 w-32" />
            <SkeletonBox className="h-11 w-full" />
            <SkeletonBox className="h-11 w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (isError || !data || !reservation || !room || !displayStatus) {
    const msg =
      error instanceof ApiError || error instanceof Error
        ? error.message
        : "Reservasi tidak ditemukan";

    return (
      <div className="mx-auto max-w-[640px] px-4 py-12 sm:px-6">
        <Card className="flex flex-col items-center gap-4 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-[#B91C1C]" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-[#0A0A0A]">{msg}</h1>
          <Link to="/my-reservations" className={buttonVariants({ variant: "outline" })}>
            Riwayat
          </Link>
        </Card>
      </div>
    );
  }

  const isPending = displayStatus === "pending_payment";
  const isPaidOrActive =
    displayStatus === "confirmed" ||
    displayStatus === "checked_in" ||
    displayStatus === "completed";

  return (
    <div className="mx-auto max-w-[960px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/my-reservations")}
            className="btn-tactile inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
            aria-label="Kembali"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0A0A0A] sm:text-2xl">
              Pembayaran
            </h1>
            <p className="text-xs text-[#525252] tabular-nums">
              {reservation.bookingCode}
            </p>
          </div>
        </div>

        <StatusBadge status={displayStatus} />
      </div>

      {isPending ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#B45309]">
          <span className="inline-flex items-center gap-2 font-medium">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Batas Bayar</span>
          </span>
          <span className="text-base font-bold tabular-nums">
            {formatCountdown(remainingMs)}
          </span>
        </div>
      ) : null}

      {isPaidOrActive ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#15803D]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Lunas</span>
          </span>
          {latestPayment?.paidAt ? (
            <span className="text-xs tabular-nums">
              {formatDateTimeId(latestPayment.paidAt)}
            </span>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "mb-6 flex items-center gap-2 rounded-[8px] border px-4 py-3 text-sm",
            feedback.type === "success" &&
              "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
            feedback.type === "error" &&
              "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
            feedback.type === "info" &&
              "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
          )}
        >
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 sm:flex-row">
            <div className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] sm:w-44">
              {room.primaryImage ? (
                <img
                  src={room.primaryImage}
                  alt={room.name}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#525252] tabular-nums">
                    Kamar {room.roomNumber}
                  </p>
                  <h2 className="text-lg font-semibold text-[#0A0A0A]">
                    {room.name}
                  </h2>
                </div>
                <Link
                  to={`/rooms/${room.id}`}
                  className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                >
                  Detail
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[#525252]">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {formatDateId(reservation.checkIn)} –{" "}
                    {formatDateId(reservation.checkOut)}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{reservation.guestCount} Tamu</span>
                </span>
              </div>

              {reservation.notes ? (
                <p className="text-xs text-[#525252]">
                  Catatan: {reservation.notes}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-xs text-[#525252]">Tamu</p>
              <p className="text-sm font-medium text-[#0A0A0A]">
                {data.user.name}
              </p>
              <p className="text-xs text-[#525252]">{data.user.email}</p>
              {data.user.phone ? (
                <p className="text-xs text-[#525252] tabular-nums">
                  {data.user.phone}
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#525252]">Transaksi</p>
              <p className="text-sm font-medium text-[#0A0A0A] tabular-nums">
                {activeOrderId ?? "-"}
              </p>
              <p className="text-xs text-[#525252]">
                Metode: {formatPaymentMethod(latestPayment?.paymentMethod)}
              </p>
            </div>
          </div>
        </Card>

        <Card className="flex h-fit flex-col gap-4 p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#0A0A0A]">Ringkasan</h2>

          <div className="space-y-2 border-b border-[#E5E7EB] pb-4 text-sm tabular-nums">
            <div className="flex items-center justify-between text-[#525252]">
              <span>
                {reservation.totalNights} malam ×{" "}
                {formatRupiah(reservation.roomPrice)}
              </span>
              <span className="text-[#0A0A0A]">
                {formatRupiah(reservation.totalPrice)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 text-base font-bold text-[#0A0A0A]">
              <span>Total</span>
              <span>{formatRupiah(reservation.totalPrice)}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {isPending ? (
              <>
                <Button
                  type="button"
                  onClick={() => void handlePayNow()}
                  isLoading={isOpeningSnap || payMutation.isPending}
                  className="w-full"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isOpeningSnap || payMutation.isPending
                      ? "Memproses..."
                      : "Bayar"}
                  </span>
                </Button>

                {activePaymentUrl && fallbackUrl ? (
                  <a
                    href={activePaymentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "w-full",
                    )}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span>Buka Midtrans</span>
                  </a>
                ) : null}

                {activeOrderId ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleSync()}
                    isLoading={syncMutation.isPending}
                    className="w-full"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Cek Status</span>
                  </Button>
                ) : null}

                {!confirmCancel ? (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setConfirmCancel(true)}
                    className="w-full"
                  >
                    Batalkan
                  </Button>
                ) : (
                  <div className="space-y-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-3">
                    <p className="text-xs font-medium text-[#B91C1C]">
                      Yakin batalkan?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirmCancel(false)}
                      >
                        Tidak
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        isLoading={cancelMutation.isPending}
                        onClick={() => void handleCancel()}
                      >
                        Ya, Batal
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : null}

            {isPaidOrActive ? (
              <Link
                to={`/invoice/${encodeURIComponent(reservation.bookingCode)}`}
                className={cn(buttonVariants({ variant: "primary" }), "w-full")}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Invoice</span>
              </Link>
            ) : null}

            <Link
              to="/my-reservations"
              className={cn(buttonVariants({ variant: "ghost" }), "w-full")}
            >
              Riwayat
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
