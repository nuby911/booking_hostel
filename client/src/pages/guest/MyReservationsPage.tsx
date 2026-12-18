import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import { Calendar, ClipboardList, Star, Users, X } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  useCancelReservation,
  useMyReservations,
} from "@/hooks/useReservations";
import { useCreateReview } from "@/hooks/useReviews";
import { ApiError } from "@/lib/api";
import { formatDateId, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ReservationItem } from "@/types";

type TabKey = "all" | "pending" | "paid" | "completed" | "cancelled";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "pending", label: "Menunggu" },
  { key: "paid", label: "Lunas" },
  { key: "completed", label: "Selesai" },
  { key: "cancelled", label: "Batal" },
];

function matchTab(item: ReservationItem, tab: TabKey): boolean {
  if (tab === "all") return true;
  if (tab === "pending") return item.status === "pending_payment";
  if (tab === "paid")
    return item.status === "confirmed" || item.status === "checked_in";
  if (tab === "completed") return item.status === "completed";
  return item.status === "cancelled" || item.status === "expired";
}

export function MyReservationsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReservationItem | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);

  const { data: items, isLoading, isError, refetch } = useMyReservations();
  const cancelMutation = useCancelReservation();
  const createReviewMutation = useCreateReview();

  const openReviewModal = (item: ReservationItem) => {
    setReviewTarget(item);
    setReviewRating(5);
    setReviewComment("");
    setReviewError(null);
  };

  const handleReviewSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewError(null);
    try {
      await createReviewMutation.mutateAsync({
        reservationId: reviewTarget.id,
        rating: reviewRating,
        comment: reviewComment.trim() || undefined,
      });
      setReviewTarget(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setReviewError(err.errors?.[0]?.message || err.message);
      } else {
        setReviewError("Gagal mengirim ulasan");
      }
    }
  };

  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const updateIndicator = useCallback(() => {
    const activeEl = tabRefs.current[activeTab];
    const container = tabListRef.current;
    if (!activeEl || !container) return;
    setIndicator({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    updateIndicator();
  }, [updateIndicator]);

  useEffect(() => {
    window.addEventListener("resize", updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [updateIndicator]);

  const filtered = useMemo(() => {
    if (!items) return [];
    return items.filter((item) => matchTab(item, activeTab));
  }, [items, activeTab]);

  const handleCancel = async (id: number) => {
    setActionError(null);
    setCancellingId(id);
    try {
      await cancelMutation.mutateAsync(id);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal membatalkan";
      setActionError(msg);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
          Riwayat
        </h1>
        <Link
          to="/rooms"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Kamar
        </Link>
      </div>

      {/* Sliding Active Indicator Tabs */}
      <div className="mb-6 overflow-x-auto border-b border-[#E5E7EB]">
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Filter status"
          className="relative inline-flex min-w-full gap-1 sm:gap-2"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                ref={(el) => {
                  tabRefs.current[tab.key] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "relative whitespace-nowrap px-3.5 py-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-[-2px]",
                  isActive
                    ? "text-[#2563EB] font-semibold"
                    : "text-[#525252] hover:text-[#0A0A0A]",
                )}
              >
                {tab.label}
              </button>
            );
          })}
          {indicator.ready ? (
            <span
              aria-hidden="true"
              className="tab-indicator pointer-events-none absolute bottom-0 left-0"
              style={{
                width: `${indicator.width}px`,
                transform: `translateX(${indicator.left}px)`,
              }}
            />
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="mb-4 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          {actionError}
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row">
                <SkeletonBox className="aspect-[16/10] w-full sm:w-40" />
                <div className="flex-1 space-y-2.5">
                  <SkeletonBox className="h-4 w-32" />
                  <SkeletonBox className="h-5 w-48" />
                  <SkeletonBox className="h-4 w-56" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm font-medium text-[#0A0A0A]">
            Gagal memuat riwayat
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-10 text-center">
          <ClipboardList
            className="h-9 w-9 text-[#9CA3AF]"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-[#525252]">Belum ada data</p>
          <Link to="/rooms" className={buttonVariants({ variant: "primary" })}>
            Cari Kamar
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isPending = item.status === "pending_payment";
            const canInvoice =
              item.status === "confirmed" ||
              item.status === "checked_in" ||
              item.status === "completed";

            return (
              <Card key={item.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <Link
                    to={`/rooms/${item.room.id}`}
                    className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] sm:w-40"
                  >
                    {item.room.primaryImage ? (
                      <img
                        src={item.room.primaryImage}
                        alt={item.room.name}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </Link>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#525252] tabular-nums">
                        {item.bookingCode}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-base font-semibold text-[#0A0A0A]">
                        {item.room.name}
                      </h2>
                      <span className="text-base font-bold text-[#0A0A0A] tabular-nums">
                        {formatRupiah(item.totalPrice)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252] tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {formatDateId(item.checkIn)} –{" "}
                          {formatDateId(item.checkOut)} ({item.totalNights} malam)
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.guestCount} Tamu</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {isPending ? (
                        <>
                          <Link
                            to={`/checkout/${encodeURIComponent(item.bookingCode)}`}
                            className={buttonVariants({
                              variant: "primary",
                              size: "sm",
                            })}
                          >
                            Bayar
                          </Link>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            isLoading={cancellingId === item.id}
                            onClick={() => void handleCancel(item.id)}
                          >
                            Batalkan
                          </Button>
                        </>
                      ) : null}

                      {canInvoice ? (
                        <Link
                          to={`/invoice/${encodeURIComponent(item.bookingCode)}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                        >
                          Invoice
                        </Link>
                      ) : null}

                      {item.status === "completed" ? (
                        item.review ? (
                          <span className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 text-xs font-semibold text-[#2563EB] tabular-nums">
                            <Star
                              className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]"
                              aria-hidden="true"
                            />
                            <span>{item.review.rating} Diulas</span>
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => openReviewModal(item)}
                          >
                            <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Tulis Ulasan</span>
                          </Button>
                        )
                      ) : null}

                      {!isPending ? (
                        <Link
                          to={`/checkout/${encodeURIComponent(item.bookingCode)}`}
                          className={buttonVariants({
                            variant: "ghost",
                            size: "sm",
                          })}
                        >
                          Detail
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {reviewTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tulis Ulasan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/45 p-4"
          onClick={() => setReviewTarget(null)}
        >
          <Card
            className="w-full max-w-[440px] bg-[#FFFFFF] p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#0A0A0A]">
                  Tulis Ulasan
                </h2>
                <p className="text-xs text-[#525252]">
                  {reviewTarget.room.name} · {reviewTarget.bookingCode}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setReviewTarget(null)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[#525252] hover:bg-[#F8FAFC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              {reviewError ? (
                <div
                  role="alert"
                  className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]"
                >
                  {reviewError}
                </div>
              ) : null}

              <div className="space-y-2">
                <span className="block text-sm font-medium text-[#0A0A0A]">
                  Rating
                </span>
                <div
                  role="radiogroup"
                  aria-label="Pilih rating"
                  className="flex items-center gap-1.5"
                >
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= reviewRating;
                    return (
                      <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={star === reviewRating}
                        aria-label={`${star} bintang`}
                        onClick={() => setReviewRating(star)}
                        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] hover:border-[#2563EB] hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                      >
                        <Star
                          className={cn(
                            "h-5 w-5",
                            active
                              ? "fill-[#F59E0B] text-[#F59E0B]"
                              : "text-[#D1D5DB]",
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                  <span className="ml-2 text-sm font-semibold text-[#0A0A0A] tabular-nums">
                    {reviewRating} / 5
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="review-comment"
                  className="block text-sm font-medium text-[#0A0A0A]"
                >
                  Komentar
                </label>
                <textarea
                  id="review-comment"
                  rows={4}
                  maxLength={1000}
                  placeholder="Bagikan pengalaman menginap Anda (opsional)"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReviewTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={createReviewMutation.isPending}
                >
                  Kirim
                </Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
