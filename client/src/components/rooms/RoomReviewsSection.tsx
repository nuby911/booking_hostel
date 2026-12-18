import { CheckCircle2, Star } from "lucide-react";
import { useRoomReviews } from "@/hooks/useReviews";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { formatDateId } from "@/lib/format";

export interface RoomReviewsSectionProps {
  roomId: number;
}

export function StarRow({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`Rating ${rating} dari 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={
            star <= rating
              ? "h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]"
              : "h-3.5 w-3.5 text-[#E5E7EB]"
          }
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function RoomReviewsSection({ roomId }: RoomReviewsSectionProps) {
  const { data, isLoading, isError, refetch } = useRoomReviews(roomId);

  return (
    <section
      aria-label="Ulasan"
      className="space-y-4 rounded-[12px] border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[#0A0A0A]">Ulasan</h2>
        {data && data.reviewCount > 0 && data.averageRating !== null ? (
          <div className="inline-flex items-center gap-2 text-sm tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 font-semibold text-[#0A0A0A]">
              <Star
                className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]"
                aria-hidden="true"
              />
              <span>{data.averageRating.toFixed(1)}</span>
            </span>
            <span className="text-xs text-[#525252]">
              {data.reviewCount} ulasan
            </span>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <SkeletonBox className="h-20 w-full rounded-[8px]" />
          <SkeletonBox className="h-20 w-full rounded-[8px]" />
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] py-6 text-center">
          <p className="text-sm text-[#525252]">Gagal memuat ulasan</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
          >
            Coba Lagi
          </Button>
        </div>
      ) : !data || data.reviews.length === 0 ? (
        <p className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-6 text-center text-sm text-[#525252]">
          Belum ada ulasan
        </p>
      ) : (
        <div className="divide-y divide-[#E5E7EB]">
          {data.reviews.map((review) => (
            <article
              key={review.id}
              className="space-y-2 py-4 first:pt-1 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#0A0A0A]">
                    {review.guestName}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-medium text-[#15803D]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>Terverifikasi</span>
                  </span>
                </div>
                <span className="text-xs text-[#525252] tabular-nums">
                  {formatDateId(review.createdAt)}
                </span>
              </div>

              <StarRow rating={review.rating} />

              {review.comment ? (
                <p className="text-sm leading-6 text-[#525252]">
                  {review.comment}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
