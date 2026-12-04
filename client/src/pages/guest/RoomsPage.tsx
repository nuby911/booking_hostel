import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useRooms } from "@/hooks/useRooms";
import { RoomCard } from "@/components/rooms/RoomCard";
import { RoomFilterBar } from "@/components/rooms/RoomFilterBar";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { diffNights } from "@/lib/format";
import type { RoomFilterParams } from "@/types";

function parseFiltersFromSearchParams(searchParams: URLSearchParams): RoomFilterParams {
  const filters: RoomFilterParams = {};

  const checkIn = searchParams.get("checkIn")?.trim() || undefined;
  const checkOut = searchParams.get("checkOut")?.trim() || undefined;
  if (checkIn && checkOut && diffNights(checkIn, checkOut) > 0) {
    filters.checkIn = checkIn;
    filters.checkOut = checkOut;
  }

  const guestsRaw = searchParams.get("guests");
  if (guestsRaw) {
    const parsed = Number(guestsRaw);
    if (Number.isInteger(parsed) && parsed >= 1) {
      filters.guests = parsed;
    }
  }

  const minPriceRaw = searchParams.get("minPrice");
  if (minPriceRaw) {
    const parsed = Number(minPriceRaw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      filters.minPrice = parsed;
    }
  }

  const maxPriceRaw = searchParams.get("maxPrice");
  if (maxPriceRaw) {
    const parsed = Number(maxPriceRaw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      filters.maxPrice = parsed;
    }
  }

  const facilitiesRaw = searchParams.get("facilities");
  if (facilitiesRaw) {
    const parsedIds = facilitiesRaw
      .split(",")
      .map((item) => Number(item.trim()))
      .filter((num) => Number.isInteger(num) && num > 0);
    if (parsedIds.length > 0) {
      filters.facilities = [...new Set(parsedIds)];
    }
  }

  const sortRaw = searchParams.get("sort");
  if (
    sortRaw === "price_asc" ||
    sortRaw === "price_desc" ||
    sortRaw === "capacity_desc"
  ) {
    filters.sort = sortRaw;
  }

  return filters;
}

export function RoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams],
  );

  const { data: rooms, isLoading, isError, refetch } = useRooms(filters);

  const handleApply = (next: RoomFilterParams) => {
    const nextParams = new URLSearchParams();
    if (next.checkIn && next.checkOut && diffNights(next.checkIn, next.checkOut) > 0) {
      nextParams.set("checkIn", next.checkIn);
      nextParams.set("checkOut", next.checkOut);
    }
    if (next.guests !== undefined && next.guests >= 1) {
      nextParams.set("guests", String(next.guests));
    }
    if (next.minPrice !== undefined && next.minPrice >= 0) {
      nextParams.set("minPrice", String(next.minPrice));
    }
    if (next.maxPrice !== undefined && next.maxPrice >= 0) {
      nextParams.set("maxPrice", String(next.maxPrice));
    }
    if (next.facilities && next.facilities.length > 0) {
      nextParams.set("facilities", [...new Set(next.facilities)].join(","));
    }
    if (next.sort) {
      nextParams.set("sort", next.sort);
    }
    setSearchParams(nextParams);
  };

  const handleReset = () => {
    setSearchParams(new URLSearchParams());
  };

  const searchContext = useMemo(
    () => ({
      checkIn: filters.checkIn,
      checkOut: filters.checkOut,
      guests: filters.guests,
    }),
    [filters.checkIn, filters.checkOut, filters.guests],
  );

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[24px] leading-[32px] lg:text-[28px] lg:leading-[36px] font-bold tracking-[-0.02em] text-[#0A0A0A]">
          Kamar
        </h1>
        {!isLoading && rooms ? (
          <span className="rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#525252] tabular-nums">
            {rooms.length} Kamar
          </span>
        ) : null}
      </div>

      <RoomFilterBar
        filters={filters}
        onApply={handleApply}
        onReset={handleReset}
      />

      {isLoading ? (
        <LoadingSkeleton variant="cards" count={6} />
      ) : isError ? (
        <EmptyState
          title="Gagal memuat kamar"
          actionLabel="Coba Lagi"
          onAction={() => {
            void refetch();
          }}
        />
      ) : !rooms || rooms.length === 0 ? (
        <EmptyState
          title="Kamar tidak ditemukan"
          actionLabel="Reset"
          onAction={handleReset}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              searchContext={searchContext}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default RoomsPage;
