import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { useRoomCalendar } from "@/hooks/useRooms";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import {
  addDaysToDateInput,
  diffNights,
  formatDate,
  toDateInputValue,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RoomStatus } from "@/types";

export interface RoomAvailabilityCalendarProps {
  roomId: number;
  roomStatus: RoomStatus;
  checkIn: string;
  checkOut: string;
  onRangeChange: (nextCheckIn: string, nextCheckOut: string) => void;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function parseYearMonth(ym: string): [number, number] {
  const [y, m] = ym.split("-").map(Number);
  return [y, m];
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = parseYearMonth(ym);
  const shifted = new Date(Date.UTC(y, m - 1 + delta, 1));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function formatMonthTitle(ym: string): string {
  const [y, m] = parseYearMonth(ym);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function formatFullDateId(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function isRangeClear(
  start: string,
  end: string,
  bookedDates: Set<string>,
): boolean {
  let cursor = start;
  let steps = 0;
  while (cursor && cursor < end && steps < 400) {
    if (bookedDates.has(cursor)) {
      return false;
    }
    cursor = addDaysToDateInput(cursor, 1);
    steps += 1;
  }
  return cursor === end;
}

export function RoomAvailabilityCalendar({
  roomId,
  roomStatus,
  checkIn,
  checkOut,
  onRangeChange,
}: RoomAvailabilityCalendarProps) {
  const today = toDateInputValue(new Date());
  const currentMonth = today.slice(0, 7);
  const maxMonth = shiftMonth(currentMonth, 12);

  const initialMonth = useMemo(() => {
    const candidate = checkIn.slice(0, 7);
    if (YEAR_MONTH_REGEX.test(candidate) && candidate >= currentMonth) {
      return candidate > maxMonth ? maxMonth : candidate;
    }
    return currentMonth;
  }, [checkIn, currentMonth, maxMonth]);

  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [draftStart, setDraftStart] = useState<string | null>(null);
  const [knownBookedByMonth, setKnownBookedByMonth] = useState<
    Record<string, string[]>
  >({});

  // Sync viewMonth when checkIn changes externally (not mid-selection)
  useEffect(() => {
    if (draftStart !== null) return;
    const candidate = checkIn.slice(0, 7);
    if (
      YEAR_MONTH_REGEX.test(candidate) &&
      candidate >= currentMonth &&
      candidate <= maxMonth
    ) {
      setViewMonth(candidate);
    }
  }, [checkIn, currentMonth, maxMonth, draftStart]);

  // Reset cached booked dates when switching to a different room
  useEffect(() => {
    setKnownBookedByMonth({});
    setDraftStart(null);
  }, [roomId]);

  const { data, isLoading, isError, refetch } = useRoomCalendar(
    roomId,
    viewMonth,
  );

  useEffect(() => {
    if (!data || data.roomId !== roomId) return;
    setKnownBookedByMonth((prev) => ({
      ...prev,
      [data.month]: data.bookedDates,
    }));
  }, [data, roomId]);

  const allBookedDates = useMemo(() => {
    const set = new Set<string>();
    for (const dates of Object.values(knownBookedByMonth)) {
      for (const d of dates) {
        set.add(d);
      }
    }
    if (data) {
      for (const d of data.bookedDates) {
        set.add(d);
      }
    }
    return set;
  }, [knownBookedByMonth, data]);

  const isMaintenance =
    roomStatus === "maintenance" || data?.roomStatus === "maintenance";

  const canGoPrev = viewMonth > currentMonth;
  const canGoNext = viewMonth < maxMonth;

  const { leadingSpacers, days } = useMemo(() => {
    const [y, m] = parseYearMonth(viewMonth);
    const firstDayUtc = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const mondayFirstOffset = (firstDayUtc + 6) % 7;
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

    const monthDays: Array<{ day: number; dateStr: string }> = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      monthDays.push({
        day,
        dateStr: `${viewMonth}-${String(day).padStart(2, "0")}`,
      });
    }

    return {
      leadingSpacers: mondayFirstOffset,
      days: monthDays,
    };
  }, [viewMonth]);

  const activeStart = draftStart ?? checkIn;
  const activeEnd = draftStart ? "" : checkOut;
  const validRangeNights =
    !draftStart && checkIn && checkOut ? diffNights(checkIn, checkOut) : 0;

  const handleDayClick = (dateStr: string) => {
    if (isMaintenance || dateStr < today) return;

    const isBooked = allBookedDates.has(dateStr);

    if (draftStart === null) {
      if (isBooked) return;
      setDraftStart(dateStr);
      return;
    }

    if (dateStr <= draftStart) {
      if (!isBooked) {
        setDraftStart(dateStr);
      }
      return;
    }

    if (!isRangeClear(draftStart, dateStr, allBookedDates)) {
      if (!isBooked) {
        setDraftStart(dateStr);
      }
      return;
    }

    onRangeChange(draftStart, dateStr);
    setDraftStart(null);
  };

  return (
    <section
      aria-label="Ketersediaan"
      className="space-y-4 rounded-[12px] border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-[#0A0A0A]">
            Ketersediaan
          </h2>
          <p className="text-xs text-[#525252] tabular-nums">
            {draftStart
              ? `Check-in ${formatDate(draftStart)} — Pilih Check-out`
              : validRangeNights > 0
                ? `${formatDate(checkIn)} – ${formatDate(checkOut)} (${validRangeNights} malam)`
                : "Pilih Check-in"}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => canGoPrev && setViewMonth(shiftMonth(viewMonth, -1))}
            disabled={!canGoPrev}
            aria-label="Bulan sebelumnya"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] transition-colors duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#2563EB] disabled:cursor-not-allowed disabled:text-[#9CA3AF] disabled:hover:border-[#E5E7EB] disabled:hover:bg-[#FFFFFF]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="min-w-[132px] text-center text-sm font-semibold text-[#0A0A0A] tabular-nums">
            {formatMonthTitle(viewMonth)}
          </span>

          <button
            type="button"
            onClick={() => canGoNext && setViewMonth(shiftMonth(viewMonth, 1))}
            disabled={!canGoNext}
            aria-label="Bulan berikutnya"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] transition-colors duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#2563EB] disabled:cursor-not-allowed disabled:text-[#9CA3AF] disabled:hover:border-[#E5E7EB] disabled:hover:bg-[#FFFFFF]"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isMaintenance ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kamar sedang perawatan</span>
        </div>
      ) : null}

      {isError && !data ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] py-8 text-center">
          <p className="text-sm text-[#525252]">Gagal memuat kalender</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
          >
            Coba Lagi
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1" aria-hidden="true">
            {WEEKDAYS.map((dayName) => (
              <div
                key={dayName}
                className="py-1 text-center text-[11px] font-medium text-[#525252]"
              >
                {dayName}
              </div>
            ))}
          </div>

          {isLoading && !data ? (
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 35 }).map((_, idx) => (
                <SkeletonBox
                  key={idx}
                  className="h-10 sm:h-11 w-full rounded-[8px]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: leadingSpacers }).map((_, idx) => (
                <div key={`spacer-${idx}`} aria-hidden="true" />
              ))}

              {days.map(({ day, dateStr }) => {
                const isPast = dateStr < today;
                const isToday = dateStr === today;
                const isBooked = allBookedDates.has(dateStr);
                const isStart = Boolean(activeStart) && dateStr === activeStart;
                const isEnd = Boolean(activeEnd) && dateStr === activeEnd;
                const isInRange =
                  Boolean(activeStart && activeEnd) &&
                  dateStr > activeStart &&
                  dateStr < activeEnd;

                const isTurnoverCheckout =
                  Boolean(draftStart) &&
                  !isMaintenance &&
                  !isPast &&
                  isBooked &&
                  dateStr > draftStart! &&
                  isRangeClear(draftStart!, dateStr, allBookedDates);

                const isDisabled =
                  isMaintenance ||
                  isPast ||
                  (isBooked && !isTurnoverCheckout);

                let statusLabel = "Tersedia";
                if (isPast) {
                  statusLabel = "Lewat";
                } else if (isMaintenance) {
                  statusLabel = "Perawatan";
                } else if (isStart || isEnd || isInRange) {
                  statusLabel = "Dipilih";
                } else if (isTurnoverCheckout) {
                  statusLabel = "Tersedia untuk check-out";
                } else if (isBooked) {
                  statusLabel = "Terpesan";
                }

                return (
                  <button
                    key={dateStr}
                    type="button"
                    data-date={dateStr}
                    disabled={isDisabled}
                    onClick={() => handleDayClick(dateStr)}
                    aria-pressed={isStart || isEnd || isInRange}
                    aria-label={`${formatFullDateId(dateStr)} — ${statusLabel}`}
                    title={
                      isTurnoverCheckout
                        ? "Tersedia untuk check-out"
                        : undefined
                    }
                    className={cn(
                      "flex h-10 sm:h-11 w-full items-center justify-center rounded-[8px] text-xs sm:text-sm tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-1",
                      isStart || isEnd
                        ? "border border-[#2563EB] bg-[#2563EB] font-semibold text-[#FFFFFF] cursor-pointer"
                        : isInRange
                          ? "border border-[#EFF6FF] bg-[#EFF6FF] font-medium text-[#2563EB] cursor-pointer"
                          : isPast || isMaintenance
                            ? "border border-transparent bg-transparent text-[#9CA3AF] cursor-not-allowed"
                            : isTurnoverCheckout
                              ? "border border-dashed border-[#2563EB] bg-[#FEF2F2] font-medium text-[#0A0A0A] hover:bg-[#EFF6FF] cursor-pointer"
                              : isBooked
                                ? "border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] line-through cursor-not-allowed"
                                : cn(
                                    "border border-transparent bg-[#FFFFFF] text-[#0A0A0A] hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#2563EB] cursor-pointer",
                                    isToday ? "ring-1 ring-[#0A0A0A]/25" : "",
                                  ),
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3 text-xs text-[#525252]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3.5 w-3.5 rounded-[4px] border border-[#E5E7EB] bg-[#FFFFFF]"
              aria-hidden="true"
            />
            <span>Tersedia</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3.5 w-3.5 rounded-[4px] border border-[#2563EB] bg-[#2563EB]"
              aria-hidden="true"
            />
            <span>Dipilih</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3.5 w-3.5 rounded-[4px] border border-[#FECACA] bg-[#FEF2F2]"
              aria-hidden="true"
            />
            <span>Terpesan</span>
          </span>
        </div>

        {draftStart ? (
          <button
            type="button"
            onClick={() => setDraftStart(null)}
            className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline"
          >
            Batal
          </button>
        ) : null}
      </div>
    </section>
  );
}
