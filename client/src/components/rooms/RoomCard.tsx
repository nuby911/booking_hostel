import { useMemo, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  Bath,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Laptop,
  Star,
  Sun,
  Tv,
  Users,
  Wifi,
  Wind,
} from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Room, RoomFilterParams } from "@/types";

export function FacilityIcon({
  icon,
  className,
}: {
  icon: string;
  className?: string;
}) {
  const normalized = icon.trim().toLowerCase();
  const iconClass = cn("h-4 w-4 shrink-0", className);

  switch (normalized) {
    case "wifi":
      return <Wifi className={iconClass} aria-hidden="true" />;
    case "wind":
    case "ac":
      return <Wind className={iconClass} aria-hidden="true" />;
    case "bath":
      return <Bath className={iconClass} aria-hidden="true" />;
    case "tv":
      return <Tv className={iconClass} aria-hidden="true" />;
    case "laptop":
      return <Laptop className={iconClass} aria-hidden="true" />;
    case "droplets":
      return <Droplets className={iconClass} aria-hidden="true" />;
    case "sun":
      return <Sun className={iconClass} aria-hidden="true" />;
    case "archive":
      return <Archive className={iconClass} aria-hidden="true" />;
    default:
      return <Check className={iconClass} aria-hidden="true" />;
  }
}

export interface RoomCardProps {
  room: Room;
  searchContext?: Pick<RoomFilterParams, "checkIn" | "checkOut" | "guests">;
  className?: string;
}

export function RoomCard({ room, searchContext, className }: RoomCardProps) {
  const photos = useMemo(() => {
    const sorted = [...(room.images ?? [])].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });
    if (sorted.length > 0) {
      return sorted.map((img) => img.imageUrl);
    }
    return room.primaryImage ? [room.primaryImage] : [];
  }, [room.images, room.primaryImage]);

  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = activeIndex < photos.length ? activeIndex : 0;

  const handlePrev = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handleNext = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % photos.length);
  };

  const handleSelectDot = (e: MouseEvent<HTMLButtonElement>, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex(idx);
  };

  const bookingHref = useMemo(() => {
    const params = new URLSearchParams();
    if (searchContext?.checkIn) params.set("checkIn", searchContext.checkIn);
    if (searchContext?.checkOut) params.set("checkOut", searchContext.checkOut);
    if (searchContext?.guests && searchContext.guests >= 1) {
      params.set("guests", String(searchContext.guests));
    }
    const qs = params.toString();
    return `/rooms/${room.id}${qs ? `?${qs}` : ""}#booking-box`;
  }, [room.id, searchContext]);

  const detailHref = `/rooms/${room.id}`;

  const statusValue =
    room.status === "maintenance"
      ? "maintenance"
      : room.available
        ? "available"
        : "unavailable";

  const visibleFacilities = room.facilities.slice(0, 3);

  return (
    <Card className={cn("room-card flex flex-col overflow-hidden", className)}>
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F8FAFC]">
        {photos.length > 0 ? (
          <Link to={detailHref} className="block h-full w-full" tabIndex={-1}>
            <img
              src={photos[safeIndex]}
              alt={`${room.name} — Foto ${safeIndex + 1}`}
              loading="lazy"
              className="room-card-img h-full w-full object-cover"
            />
          </Link>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#9CA3AF]">
            <BedDouble className="h-10 w-10" aria-hidden="true" />
          </div>
        )}

        {photos.length > 1 ? (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label={`Foto sebelumnya untuk ${room.name}`}
              className="btn-tactile absolute left-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#0A0A0A] hover:bg-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={`Foto berikutnya untuk ${room.name}`}
              className="btn-tactile absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#0A0A0A] hover:bg-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div
              className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#0A0A0A]/55 px-2 py-1"
              role="group"
              aria-label="Pilih foto kamar"
            >
              {photos.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => handleSelectDot(e, idx)}
                  aria-label={`Foto ${idx + 1}`}
                  aria-pressed={idx === safeIndex}
                  className={cn(
                    "h-2 rounded-full transition-[width,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-[#FFFFFF]",
                    idx === safeIndex ? "w-4 bg-[#FFFFFF]" : "w-2 bg-[#FFFFFF]/60 hover:bg-[#FFFFFF]/85",
                  )}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base sm:text-lg font-semibold leading-6 text-[#0A0A0A]">
              <Link
                to={detailHref}
                className="hover:text-[#2563EB] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 rounded-[4px]"
              >
                {room.name}
              </Link>
            </h3>
            <StatusBadge status={statusValue} className="shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#525252]">
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-1 font-medium text-[#0A0A0A] tabular-nums">
              <Users className="h-3.5 w-3.5 text-[#525252]" aria-hidden="true" />
              <span>{room.capacity} Tamu</span>
            </span>

            {room.reviewCount && room.reviewCount > 0 && room.averageRating != null ? (
              <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#FFFFFF] px-2 py-1 font-medium text-[#0A0A0A] tabular-nums">
                <Star
                  className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]"
                  aria-hidden="true"
                />
                <span>{room.averageRating.toFixed(1)}</span>
                <span className="text-[#525252]">({room.reviewCount})</span>
              </span>
            ) : null}

            {visibleFacilities.map((facility) => (
              <span
                key={facility.id}
                title={facility.name}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#FFFFFF] px-2 py-1 text-[#525252]"
              >
                <FacilityIcon icon={facility.icon} className="h-3.5 w-3.5 text-[#2563EB]" />
                <span className="max-w-[90px] truncate">{facility.name}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3">
          <div className="tabular-nums">
            <span className="text-base sm:text-lg font-bold text-[#0A0A0A]">
              {formatRupiah(room.pricePerNight)}
            </span>
            <span className="text-xs text-[#525252]"> / malam</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={detailHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-10 px-3.5")}
            >
              Detail
            </Link>
            <Link
              to={bookingHref}
              className={cn(buttonVariants({ variant: "primary", size: "sm" }), "h-10 px-3.5")}
            >
              Pesan
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
