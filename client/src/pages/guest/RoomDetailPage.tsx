import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, DoorClosed, Star, Users } from "lucide-react";
import { useRoomDetail } from "@/hooks/useRooms";
import { FacilityIcon } from "@/components/rooms/RoomCard";
import { RoomAvailabilityCalendar } from "@/components/rooms/RoomAvailabilityCalendar";
import { RoomGallery } from "@/components/rooms/RoomGallery";
import { RoomReviewsSection } from "@/components/rooms/RoomReviewsSection";
import { BookingBox } from "@/components/rooms/BookingBox";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { addDaysToDateInput, diffNights, toDateInputValue } from "@/lib/format";
import { cn } from "@/lib/utils";

export function RoomDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const { data: room, isLoading, isError } = useRoomDetail(id);

  const rawCheckIn = searchParams.get("checkIn")?.trim() || undefined;
  const rawCheckOut = searchParams.get("checkOut")?.trim() || undefined;
  const hasValidQueryDates =
    Boolean(rawCheckIn && rawCheckOut) &&
    diffNights(rawCheckIn!, rawCheckOut!) > 0;

  const guestsParam = Number(searchParams.get("guests"));
  const initialGuests =
    Number.isInteger(guestsParam) && guestsParam >= 1 ? guestsParam : undefined;

  const today = toDateInputValue(new Date());
  const defaultCheckIn = hasValidQueryDates ? rawCheckIn! : today;
  const defaultCheckOut = hasValidQueryDates
    ? rawCheckOut!
    : addDaysToDateInput(today, 1);

  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);

  useEffect(() => {
    if (hasValidQueryDates && rawCheckIn && rawCheckOut) {
      setCheckIn(rawCheckIn);
      setCheckOut(rawCheckOut);
    }
  }, [hasValidQueryDates, rawCheckIn, rawCheckOut]);

  const handleCheckInChange = (nextCheckIn: string) => {
    setCheckIn(nextCheckIn);
    if (nextCheckIn && diffNights(nextCheckIn, checkOut) <= 0) {
      setCheckOut(addDaysToDateInput(nextCheckIn, 1));
    }
  };

  const handleCheckOutChange = (nextCheckOut: string) => {
    setCheckOut(nextCheckOut);
  };

  const handleCalendarRangeChange = (
    nextCheckIn: string,
    nextCheckOut: string,
  ) => {
    setCheckIn(nextCheckIn);
    setCheckOut(nextCheckOut);
  };

  useEffect(() => {
    if (!room) return;
    if (location.hash === "#booking-box") {
      const el = document.getElementById("booking-box");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [room, location.hash]);

  if (isLoading) {
    return <LoadingSkeleton variant="detail" />;
  }

  if (isError || !room) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
        <EmptyState
          title="Kamar tidak ditemukan"
          actionLabel="Kembali"
          onAction={() => navigate("/rooms")}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:py-8">
      <div>
        <Link
          to="/rooms"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "px-2.5")}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 lg:items-start">
        <div className="space-y-6 lg:col-span-2">
          <RoomGallery
            roomName={room.name}
            images={room.images}
            primaryImage={room.primaryImage}
          />

          <div className="space-y-4 rounded-[12px] border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <h1 className="text-[22px] leading-[30px] sm:text-[26px] sm:leading-[34px] font-bold tracking-[-0.02em] text-[#0A0A0A]">
                  {room.name}
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-sm text-[#525252]">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <DoorClosed className="h-4 w-4 text-[#525252]" aria-hidden="true" />
                    <span>Kamar #{room.roomNumber}</span>
                  </span>
                  <span className="text-[#E5E7EB]" aria-hidden="true">
                    •
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Users className="h-4 w-4 text-[#525252]" aria-hidden="true" />
                    <span>{room.capacity} Tamu</span>
                  </span>
                  {room.reviewCount &&
                  room.reviewCount > 0 &&
                  room.averageRating != null ? (
                    <>
                      <span className="text-[#E5E7EB]" aria-hidden="true">
                        •
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#0A0A0A] tabular-nums">
                        <Star
                          className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]"
                          aria-hidden="true"
                        />
                        <span>{room.averageRating.toFixed(1)}</span>
                        <span className="font-normal text-[#525252]">
                          ({room.reviewCount} ulasan)
                        </span>
                      </span>
                    </>
                  ) : null}
                </div>
              </div>

              <StatusBadge
                status={room.status === "maintenance" ? "maintenance" : "available"}
              />
            </div>

            {room.description ? (
              <p className="border-t border-[#E5E7EB] pt-4 text-sm leading-6 text-[#525252]">
                {room.description}
              </p>
            ) : null}

            {room.facilities.length > 0 ? (
              <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
                <h2 className="text-base font-semibold text-[#0A0A0A]">Fasilitas</h2>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {room.facilities.map((facility) => (
                    <div
                      key={facility.id}
                      className="flex items-center gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0A0A0A]"
                    >
                      <FacilityIcon
                        icon={facility.icon}
                        className="h-4 w-4 text-[#2563EB]"
                      />
                      <span className="truncate">{facility.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <RoomAvailabilityCalendar
            roomId={room.id}
            roomStatus={room.status}
            checkIn={checkIn}
            checkOut={checkOut}
            onRangeChange={handleCalendarRangeChange}
          />

          <RoomReviewsSection roomId={room.id} />
        </div>

        <div className="lg:col-span-1">
          <BookingBox
            room={room}
            checkIn={checkIn}
            checkOut={checkOut}
            onCheckInChange={handleCheckInChange}
            onCheckOutChange={handleCheckOutChange}
            initialGuests={initialGuests}
          />
        </div>
      </div>
    </div>
  );
}

export default RoomDetailPage;
