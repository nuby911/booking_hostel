import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RecommendedRoomCard } from "@/types";

export interface AIChatRoomCardProps {
  room: RecommendedRoomCard;
  index: number;
  onNavigate?: () => void;
}

export function AIChatRoomCard({
  room,
  index,
  onNavigate,
}: AIChatRoomCardProps) {
  const params = new URLSearchParams();
  if (room.checkIn) params.set("checkIn", room.checkIn);
  if (room.checkOut) params.set("checkOut", room.checkOut);
  const qs = params.toString();
  const detailUrl = `/rooms/${room.id}${qs ? `?${qs}` : ""}`;
  const bookUrl = `${detailUrl}#booking-box`;

  return (
    <div
      className="ai-room-card-enter overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-[#FFFFFF]"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="flex gap-3 p-2.5">
        <div className="h-16 w-24 shrink-0 overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC]">
          {room.primaryImage ? (
            <img
              src={room.primaryImage}
              alt={room.name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-1.5">
            <p className="truncate text-xs font-semibold text-[#0A0A0A]">
              {room.name}
            </p>
            <span className="shrink-0 text-[10px] text-[#525252] tabular-nums">
              #{room.roomNumber}
            </span>
          </div>

          <p className="inline-flex items-center gap-1 text-[11px] text-[#525252] tabular-nums">
            <Users className="h-3 w-3" aria-hidden="true" />
            <span>{room.capacity} Tamu</span>
          </p>

          <p className="text-xs font-bold text-[#0A0A0A] tabular-nums">
            {formatRupiah(room.pricePerNight)}
            <span className="font-normal text-[#525252]"> / malam</span>
          </p>
        </div>
      </div>

      {room.facilities.length > 0 ? (
        <div className="flex flex-wrap gap-1 border-t border-[#E5E7EB] px-2.5 py-1.5">
          {room.facilities.slice(0, 3).map((fac) => (
            <span
              key={fac}
              className="rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[10px] text-[#525252]"
            >
              {fac}
            </span>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1.5 border-t border-[#E5E7EB] p-2">
        <Link
          to={detailUrl}
          onClick={onNavigate}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "h-8 px-2 text-xs",
          )}
        >
          Detail
        </Link>
        <Link
          to={bookUrl}
          onClick={onNavigate}
          className={cn(
            buttonVariants({ variant: "primary", size: "sm" }),
            "h-8 px-2 text-xs",
          )}
        >
          Pesan
        </Link>
      </div>
    </div>
  );
}
