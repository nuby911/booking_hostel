import { useState } from "react";
import { Eye, EyeOff, Star, Trash2 } from "lucide-react";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { StarRow } from "@/components/rooms/RoomReviewsSection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  useAdminReviews,
  useDeleteReview,
  useToggleReviewVisibility,
} from "@/hooks/useAdmin";
import { ApiError } from "@/lib/api";
import { formatDateId } from "@/lib/format";

export function AdminReviewsPage() {
  const { data: reviews, isLoading, isError, refetch } = useAdminReviews();
  const toggleMutation = useToggleReviewVisibility();
  const deleteMutation = useDeleteReview();

  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleToggle = async (id: number, currentVisible: boolean) => {
    setErrorMessage(null);
    setBusyId(id);
    try {
      await toggleMutation.mutateAsync({ id, isVisible: !currentVisible });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal mengubah status ulasan",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Hapus ulasan ini secara permanen?")) return;
    setErrorMessage(null);
    setBusyId(id);
    try {
      await deleteMutation.mutateAsync(id);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menghapus ulasan",
      );
    } finally {
      setBusyId(null);
    }
  };

  const totalReviews = reviews?.length ?? 0;
  const visibleCount = reviews?.filter((r) => r.isVisible).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0A0A0A]">
            Ulasan
          </h1>
          <p className="text-sm text-[#525252] tabular-nums">
            {totalReviews} ulasan · {visibleCount} tampil
          </p>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          {errorMessage}
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <SkeletonBox key={idx} className="h-28 w-full rounded-[12px]" />
          ))}
        </div>
      ) : isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm font-medium text-[#0A0A0A]">
            Gagal memuat daftar ulasan
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : !reviews || reviews.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <Star className="h-8 w-8 text-[#9CA3AF]" aria-hidden="true" />
          <p className="text-sm font-medium text-[#525252]">Belum ada ulasan</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => {
            const isBusy = busyId === review.id;
            return (
              <Card key={review.id} className="p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#0A0A0A]">
                        {review.guest.name}
                      </span>
                      <span className="text-xs text-[#525252]">
                        ({review.guest.email})
                      </span>
                      <Badge
                        variant={review.isVisible ? "success" : "default"}
                      >
                        {review.isVisible ? "Tampil" : "Disembunyikan"}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#525252] tabular-nums">
                      <StarRow rating={review.rating} />
                      <span>
                        Kamar #{review.room.roomNumber} — {review.room.name}
                      </span>
                      <span>{review.bookingCode}</span>
                      <span>{formatDateId(review.createdAt)}</span>
                    </div>

                    {review.comment ? (
                      <p className="text-sm leading-6 text-[#0A0A0A]">
                        {review.comment}
                      </p>
                    ) : (
                      <p className="text-xs italic text-[#9CA3AF]">
                        Tanpa komentar tertulis
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleToggle(review.id, review.isVisible)}
                    >
                      {review.isVisible ? (
                        <>
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                          <span>Sembunyikan</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          <span>Tampilkan</span>
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleDelete(review.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Hapus</span>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default AdminReviewsPage;
