import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronUp, ChevronDown, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreateReservation } from "@/hooks/useReservations";
import { useRoomAvailability } from "@/hooks/useRooms";
import { ApiError } from "@/lib/api";
import { StatusBadge } from "@/components/common/StatusBadge";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  addDaysToDateInput,
  diffNights,
  formatRupiah,
  toDateInputValue,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RoomDetail } from "@/types";

export interface BookingBoxProps {
  room: RoomDetail;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
}

const SELECT_CLASS =
  "flex h-11 lg:h-10 w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] transition-colors duration-150 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20";

export function BookingBox({
  room,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
}: BookingBoxProps) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const today = toDateInputValue(new Date());
  const defaultCheckIn = initialCheckIn || today;
  const defaultCheckOut =
    initialCheckOut && diffNights(defaultCheckIn, initialCheckOut) > 0
      ? initialCheckOut
      : addDaysToDateInput(defaultCheckIn, 1);

  const clampedInitialGuests =
    initialGuests && initialGuests >= 1
      ? Math.min(initialGuests, room.capacity)
      : 1;

  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [guests, setGuests] = useState(clampedInitialGuests);
  const [notes, setNotes] = useState("");
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const createReservation = useCreateReservation();

  useEffect(() => {
    if (initialCheckIn) {
      setCheckIn(initialCheckIn);
      if (initialCheckOut && diffNights(initialCheckIn, initialCheckOut) > 0) {
        setCheckOut(initialCheckOut);
      } else {
        setCheckOut(addDaysToDateInput(initialCheckIn, 1));
      }
    }
    if (initialGuests && initialGuests >= 1) {
      setGuests(Math.min(initialGuests, room.capacity));
    }
  }, [initialCheckIn, initialCheckOut, initialGuests, room.capacity]);

  const nights = diffNights(checkIn, checkOut);
  const hasValidRange = nights > 0;

  const {
    data: availability,
    isLoading: isCheckingAvailability,
    isError: isAvailabilityError,
  } = useRoomAvailability(room.id, checkIn, checkOut);

  const handleCheckInChange = (nextCheckIn: string) => {
    setBookingError(null);
    setCheckIn(nextCheckIn);
    if (nextCheckIn && diffNights(nextCheckIn, checkOut) <= 0) {
      setCheckOut(addDaysToDateInput(nextCheckIn, 1));
    }
  };

  const handleCheckOutChange = (nextCheckOut: string) => {
    setBookingError(null);
    setCheckOut(nextCheckOut);
  };

  const handleGuestsChange = (nextGuests: number) => {
    setBookingError(null);
    setGuests(nextGuests);
  };

  const isMaintenance = room.status === "maintenance";
  const isAvailable =
    !isMaintenance &&
    (availability ? availability.available : true);

  const displayNights = availability?.totalNights ?? (hasValidRange ? nights : 0);
  const displayNightlyPrice = availability?.pricePerNight ?? room.pricePerNight;
  const displayTotalPrice =
    availability?.totalPrice ??
    (hasValidRange ? displayNights * displayNightlyPrice : 0);

  const badgeStatus = isMaintenance
    ? "maintenance"
    : availability
      ? availability.available
        ? "available"
        : "unavailable"
      : "available";

  const canBook =
    !isMaintenance &&
    hasValidRange &&
    !isCheckingAvailability &&
    !isAvailabilityError &&
    isAvailable &&
    !createReservation.isPending;

  const handleBookClick = async () => {
    if (!canBook) return;
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location } });
      return;
    }

    setBookingError(null);
    try {
      const result = await createReservation.mutateAsync({
        roomId: room.id,
        checkIn,
        checkOut,
        guestCount: guests,
        notes: notes.trim() || undefined,
      });
      setMobileSheetOpen(false);
      navigate(`/checkout/${encodeURIComponent(result.reservation.bookingCode)}`, {
        state: { initialPayment: result.payment },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setBookingError(err.message);
      } else if (err instanceof Error) {
        setBookingError(err.message);
      } else {
        setBookingError("Gagal membuat reservasi");
      }
    }
  };

  const renderControls = (idPrefix: string) => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-checkin`}
            className="block text-xs font-medium text-[#525252]"
          >
            Check-in
          </label>
          <Input
            id={`${idPrefix}-checkin`}
            type="date"
            min={today}
            value={checkIn}
            onChange={(e) => handleCheckInChange(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-checkout`}
            className="block text-xs font-medium text-[#525252]"
          >
            Check-out
          </label>
          <Input
            id={`${idPrefix}-checkout`}
            type="date"
            min={checkIn ? addDaysToDateInput(checkIn, 1) : today}
            value={checkOut}
            onChange={(e) => handleCheckOutChange(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-guests`}
          className="block text-xs font-medium text-[#525252]"
        >
          Tamu
        </label>
        <select
          id={`${idPrefix}-guests`}
          value={guests}
          onChange={(e) => handleGuestsChange(Number(e.target.value))}
          className={cn(SELECT_CLASS, "tabular-nums")}
        >
          {Array.from({ length: room.capacity }).map((_, idx) => {
            const count = idx + 1;
            return (
              <option key={count} value={count}>
                {count} Tamu
              </option>
            );
          })}
        </select>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-notes`}
          className="block text-xs font-medium text-[#525252]"
        >
          Catatan
        </label>
        <Input
          id={`${idPrefix}-notes`}
          type="text"
          maxLength={500}
          placeholder="Opsional"
          value={notes}
          onChange={(e) => {
            setBookingError(null);
            setNotes(e.target.value);
          }}
        />
      </div>

      {hasValidRange ? (
        <div className="space-y-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-sm">
          {isCheckingAvailability ? (
            <div className="space-y-2">
              <SkeletonBox className="h-4 w-40" />
              <SkeletonBox className="h-5 w-32" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-[#525252] tabular-nums">
                <span>
                  {displayNights} malam × {formatRupiah(displayNightlyPrice)}
                </span>
                <span className="font-medium text-[#0A0A0A]">
                  {formatRupiah(displayTotalPrice)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2 tabular-nums">
                <span className="font-semibold text-[#0A0A0A]">Total</span>
                <span className="text-base font-bold text-[#0A0A0A]">
                  {formatRupiah(displayTotalPrice)}
                </span>
              </div>
            </>
          )}
        </div>
      ) : (
        <p className="text-xs text-[#B91C1C]">
          Check-out harus setelah Check-in
        </p>
      )}

      {bookingError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-sm text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{bookingError}</span>
        </div>
      ) : null}

      <Button
        type="button"
        onClick={() => void handleBookClick()}
        disabled={!canBook}
        isLoading={createReservation.isPending}
        className="w-full"
      >
        {createReservation.isPending ? "Memproses..." : "Pesan"}
      </Button>
    </div>
  );

  return (
    <>
      <Card
        id="booking-box"
        className="p-5 sm:p-6 lg:sticky lg:top-24"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-4">
          <div className="tabular-nums">
            <span className="text-xl font-bold text-[#0A0A0A]">
              {formatRupiah(room.pricePerNight)}
            </span>
            <span className="text-xs text-[#525252]"> / malam</span>
          </div>
          <StatusBadge status={badgeStatus} />
        </div>

        {renderControls("booking")}
      </Card>

      {/* Mobile Sticky Bottom Bar + Expandable Sheet */}
      <div className="fixed bottom-16 left-0 right-0 z-30 border-t border-[#E5E7EB] bg-[#FFFFFF] lg:hidden">
        {mobileSheetOpen ? (
          <div className="border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 py-4">
            <div className="mb-3 flex items-center justify-between">
              <StatusBadge status={badgeStatus} />
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Tutup panel pesan"
                className="inline-flex h-9 items-center gap-1 rounded-[8px] px-2 text-xs font-medium text-[#525252] hover:bg-[#F8FAFC]"
              >
                <span>Tutup</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderControls("mobile-booking")}
          </div>
        ) : null}

        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setMobileSheetOpen((prev) => !prev)}
            className="flex min-w-0 flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 rounded-[6px]"
          >
            <span className="inline-flex items-center gap-1 text-base font-bold text-[#0A0A0A] tabular-nums">
              <span>
                {hasValidRange && displayTotalPrice > 0
                  ? formatRupiah(displayTotalPrice)
                  : formatRupiah(room.pricePerNight)}
              </span>
              <ChevronUp
                className={cn(
                  "h-4 w-4 text-[#525252] transition-transform duration-150",
                  mobileSheetOpen ? "rotate-180" : "",
                )}
                aria-hidden="true"
              />
            </span>
            <span className="text-xs text-[#525252] tabular-nums">
              {hasValidRange
                ? `${displayNights} malam · ${guests} Tamu`
                : "Per malam"}
            </span>
          </button>

          <Button
            type="button"
            onClick={() => {
              if (!mobileSheetOpen) {
                setMobileSheetOpen(true);
              } else {
                void handleBookClick();
              }
            }}
            disabled={!canBook && mobileSheetOpen}
            isLoading={mobileSheetOpen && createReservation.isPending}
            className="shrink-0 px-6"
          >
            {mobileSheetOpen && createReservation.isPending ? "Memproses..." : "Pesan"}
          </Button>
        </div>
      </div>
    </>
  );
}
