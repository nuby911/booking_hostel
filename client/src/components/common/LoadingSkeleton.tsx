import { cn } from "@/lib/utils";

export function SkeletonBox({ className }: { className?: string }) {
  return <div className={cn("skeleton-flat", className)} aria-hidden="true" />;
}

export function RoomCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-[#FFFFFF]">
      <SkeletonBox className="aspect-[16/10] w-full rounded-none" />
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBox className="h-5 w-36" />
          <SkeletonBox className="h-5 w-16 rounded-full" />
        </div>
        <div className="flex gap-2">
          <SkeletonBox className="h-4 w-16" />
          <SkeletonBox className="h-4 w-16" />
        </div>
        <div className="flex items-center justify-between pt-2">
          <SkeletonBox className="h-6 w-28" />
          <div className="flex gap-2">
            <SkeletonBox className="h-10 w-20" />
            <SkeletonBox className="h-10 w-20" />
          </div>
        </div>
      </div>
    </div>
  );
}

export interface LoadingSkeletonProps {
  variant?: "page" | "cards" | "detail" | "form";
  count?: number;
  className?: string;
}

export function LoadingSkeleton({
  variant = "page",
  count = 3,
  className,
}: LoadingSkeletonProps) {
  if (variant === "cards") {
    return (
      <div
        className={cn("grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3", className)}
        aria-busy="true"
        aria-label="Memuat"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <RoomCardSkeleton key={idx} />
        ))}
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div
        className={cn("mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8", className)}
        aria-busy="true"
        aria-label="Memuat"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <SkeletonBox className="aspect-[16/9] w-full rounded-[12px]" />
            <div className="flex gap-3">
              <SkeletonBox className="h-16 w-24" />
              <SkeletonBox className="h-16 w-24" />
              <SkeletonBox className="h-16 w-24" />
            </div>
            <SkeletonBox className="h-7 w-56" />
            <SkeletonBox className="h-20 w-full" />
          </div>
          <div className="rounded-[12px] border border-[#E5E7EB] p-6 space-y-4 h-fit">
            <SkeletonBox className="h-7 w-36" />
            <SkeletonBox className="h-10 w-full" />
            <SkeletonBox className="h-10 w-full" />
            <SkeletonBox className="h-11 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div
        className={cn("mx-auto w-full max-w-[400px] rounded-[12px] border border-[#E5E7EB] p-6 space-y-4", className)}
        aria-busy="true"
        aria-label="Memuat"
      >
        <SkeletonBox className="h-7 w-32" />
        <SkeletonBox className="h-10 w-full" />
        <SkeletonBox className="h-10 w-full" />
        <SkeletonBox className="h-11 w-full" />
      </div>
    );
  }

  return (
    <div
      className={cn("mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 space-y-6", className)}
      aria-busy="true"
      aria-label="Memuat"
    >
      <SkeletonBox className="h-8 w-48" />
      <SkeletonBox className="h-44 w-full rounded-[12px]" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <RoomCardSkeleton />
        <RoomCardSkeleton />
        <RoomCardSkeleton />
      </div>
    </div>
  );
}
