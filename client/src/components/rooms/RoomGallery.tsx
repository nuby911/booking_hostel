import { useCallback, useEffect, useMemo, useState } from "react";
import { BedDouble, ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RoomImage } from "@/types";

export interface RoomGalleryProps {
  roomName: string;
  images: RoomImage[];
  primaryImage: string | null;
}

export function RoomGallery({ roomName, images, primaryImage }: RoomGalleryProps) {
  const photos = useMemo(() => {
    const sorted = [...images].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });
    if (sorted.length > 0) {
      return sorted.map((img) => img.imageUrl);
    }
    return primaryImage ? [primaryImage] : [];
  }, [images, primaryImage]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [fading, setFading] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const safeIndex = activeIndex < photos.length ? activeIndex : 0;

  const selectIndex = useCallback(
    (nextIdx: number) => {
      if (photos.length === 0) return;
      const wrapped = (nextIdx + photos.length) % photos.length;
      if (wrapped === safeIndex) return;
      setFading(true);
      setActiveIndex(wrapped);
    },
    [photos.length, safeIndex],
  );

  useEffect(() => {
    if (!fading) return;
    const timer = window.setTimeout(() => setFading(false), 180);
    return () => window.clearTimeout(timer);
  }, [fading]);

  useEffect(() => {
    if (!lightboxOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowLeft") {
        selectIndex(safeIndex - 1);
      } else if (e.key === "ArrowRight") {
        selectIndex(safeIndex + 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, safeIndex, selectIndex]);

  if (photos.length === 0) {
    return (
      <div className="flex aspect-[16/9] w-full items-center justify-center rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] text-[#9CA3AF]">
        <BedDouble className="h-12 w-12" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC]">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Perbesar foto ${roomName}`}
          className="group block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
        >
          <img
            src={photos[safeIndex]}
            alt={`${roomName} — Foto ${safeIndex + 1}`}
            className={cn(
              "gallery-main-img h-full w-full object-cover",
              fading ? "opacity-80" : "opacity-100",
            )}
          />
          <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF]/95 px-2.5 py-1.5 text-xs font-medium text-[#0A0A0A]">
            <Expand className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span className="tabular-nums">
              {safeIndex + 1} / {photos.length}
            </span>
          </span>
        </button>

        {photos.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => selectIndex(safeIndex - 1)}
              aria-label="Foto sebelumnya"
              className="btn-tactile absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#0A0A0A] hover:bg-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => selectIndex(safeIndex + 1)}
              aria-label="Foto berikutnya"
              className="btn-tactile absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#0A0A0A] hover:bg-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>

      {photos.length > 1 ? (
        <div
          className="flex items-center gap-2.5 overflow-x-auto pb-1"
          role="group"
          aria-label="Galeri thumbnail"
        >
          {photos.map((src, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => selectIndex(idx)}
                aria-label={`Lihat foto ${idx + 1}`}
                aria-pressed={active}
                className={cn(
                  "btn-tactile relative h-16 w-24 shrink-0 overflow-hidden rounded-[8px] border bg-[#F8FAFC] cursor-pointer",
                  "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                  active
                    ? "border-2 border-[#2563EB]"
                    : "border-[#E5E7EB] opacity-80 hover:opacity-100",
                )}
              >
                <img
                  src={src}
                  alt={`${roomName} — Thumbnail ${idx + 1}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}

      {lightboxOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Galeri ${roomName}`}
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative flex w-full max-w-[1000px] flex-col items-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between text-sm text-[#FFFFFF]">
              <span className="font-medium truncate">{roomName}</span>
              <div className="flex items-center gap-3">
                <span className="tabular-nums text-xs text-[#E5E7EB]">
                  {safeIndex + 1} / {photos.length}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Tutup galeri"
                  className="btn-tactile flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative flex w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#0A0A0A]">
              <img
                src={photos[safeIndex]}
                alt={`${roomName} — Foto ${safeIndex + 1}`}
                className="gallery-main-img max-h-[75vh] w-full object-contain"
              />

              {photos.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => selectIndex(safeIndex - 1)}
                    aria-label="Foto sebelumnya"
                    className="btn-tactile absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectIndex(safeIndex + 1)}
                    aria-label="Foto berikutnya"
                    className="btn-tactile absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
