import { useEffect, useState, type FormEvent } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { useFacilities } from "@/hooks/useRooms";
import { FacilityIcon } from "@/components/rooms/RoomCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDaysToDateInput, diffNights, formatRupiah, toDateInputValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RoomFilterParams } from "@/types";

export interface RoomFilterBarProps {
  filters: RoomFilterParams;
  onApply: (next: RoomFilterParams) => void;
  onReset: () => void;
}

const PRICE_OPTIONS = [
  { label: "Semua", value: "" },
  { label: formatRupiah(200000), value: "200000" },
  { label: formatRupiah(250000), value: "250000" },
  { label: formatRupiah(350000), value: "350000" },
  { label: formatRupiah(500000), value: "500000" },
];

const SORT_OPTIONS: Array<{
  label: string;
  value: "" | "price_asc" | "price_desc" | "capacity_desc";
}> = [
  { label: "Standar", value: "" },
  { label: "Termurah", value: "price_asc" },
  { label: "Termahal", value: "price_desc" },
  { label: "Kapasitas", value: "capacity_desc" },
];

const SELECT_CLASS =
  "flex h-11 lg:h-10 w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] transition-colors duration-150 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20";

export function RoomFilterBar({ filters, onApply, onReset }: RoomFilterBarProps) {
  const { data: facilities = [] } = useFacilities();
  const today = toDateInputValue(new Date());

  const [checkIn, setCheckIn] = useState(filters.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(filters.checkOut ?? "");
  const [guests, setGuests] = useState(filters.guests ? String(filters.guests) : "");
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice ? String(filters.maxPrice) : "");
  const [selectedFacilities, setSelectedFacilities] = useState<number[]>(
    filters.facilities ?? [],
  );
  const [sort, setSort] = useState<"" | "price_asc" | "price_desc" | "capacity_desc">(
    filters.sort ?? "",
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setCheckIn(filters.checkIn ?? "");
    setCheckOut(filters.checkOut ?? "");
    setGuests(filters.guests ? String(filters.guests) : "");
    setMaxPrice(filters.maxPrice ? String(filters.maxPrice) : "");
    setSelectedFacilities(filters.facilities ?? []);
    setSort(filters.sort ?? "");
  }, [filters]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const activeFilterCount =
    (filters.checkIn && filters.checkOut ? 1 : 0) +
    (filters.guests ? 1 : 0) +
    (filters.maxPrice ? 1 : 0) +
    (filters.facilities?.length ?? 0) +
    (filters.sort ? 1 : 0);

  const handleCheckInChange = (val: string) => {
    setCheckIn(val);
    if (val && (!checkOut || diffNights(val, checkOut) <= 0)) {
      setCheckOut(addDaysToDateInput(val, 1));
    }
    if (!val) {
      setCheckOut("");
    }
  };

  const handleCheckOutChange = (val: string) => {
    setCheckOut(val);
    if (val && !checkIn) {
      setCheckIn(today);
    }
  };

  const toggleFacility = (id: number) => {
    setSelectedFacilities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const buildDraftFilters = (overrideSort?: typeof sort): RoomFilterParams => {
    const next: RoomFilterParams = {};
    if (checkIn && checkOut && diffNights(checkIn, checkOut) > 0) {
      next.checkIn = checkIn;
      next.checkOut = checkOut;
    }
    const parsedGuests = Number(guests);
    if (guests && Number.isInteger(parsedGuests) && parsedGuests >= 1) {
      next.guests = parsedGuests;
    }
    const parsedMaxPrice = Number(maxPrice);
    if (maxPrice && Number.isFinite(parsedMaxPrice) && parsedMaxPrice >= 0) {
      next.maxPrice = parsedMaxPrice;
    }
    if (selectedFacilities.length > 0) {
      next.facilities = [...new Set(selectedFacilities)];
    }
    const finalSort = overrideSort !== undefined ? overrideSort : sort;
    if (finalSort) {
      next.sort = finalSort;
    }
    return next;
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onApply(buildDraftFilters());
    setMobileOpen(false);
  };

  const handleResetClick = () => {
    setCheckIn("");
    setCheckOut("");
    setGuests("");
    setMaxPrice("");
    setSelectedFacilities([]);
    setSort("");
    onReset();
    setMobileOpen(false);
  };

  const renderFacilityChips = () => {
    if (facilities.length === 0) return null;
    return (
      <div className="space-y-2">
        <span className="block text-xs font-medium text-[#525252]">Fasilitas</span>
        <div className="flex flex-wrap gap-2">
          {facilities.map((facility) => {
            const active = selectedFacilities.includes(facility.id);
            return (
              <button
                key={facility.id}
                type="button"
                onClick={() => toggleFacility(facility.id)}
                aria-pressed={active}
                className={cn(
                  "btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer",
                  "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                  active
                    ? "border-[#2563EB] bg-[#2563EB] text-[#FFFFFF]"
                    : "border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#EFF6FF] hover:border-[#2563EB]",
                )}
              >
                <FacilityIcon
                  icon={facility.icon}
                  className={cn("h-3.5 w-3.5", active ? "text-[#FFFFFF]" : "text-[#2563EB]")}
                />
                <span>{facility.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Mobile Compact Bar */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <Button
          type="button"
          variant="outline"
          onClick={() => setMobileOpen(true)}
          className="flex-1 justify-center"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Filter</span>
          {activeFilterCount > 0 ? (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#2563EB] px-1.5 text-[11px] font-semibold text-[#FFFFFF] tabular-nums">
              {activeFilterCount}
            </span>
          ) : null}
        </Button>

        <div className="w-[156px]">
          <label htmlFor="mobile-sort-quick" className="sr-only">
            Urutkan
          </label>
          <select
            id="mobile-sort-quick"
            value={sort}
            onChange={(e) => {
              const nextSort = e.target.value as typeof sort;
              setSort(nextSort);
              onApply(buildDraftFilters(nextSort));
            }}
            className={SELECT_CLASS}
            aria-label="Urutkan"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value || "default"} value={opt.value}>
                {opt.value ? opt.label : "Urutkan"}
              </option>
            ))}
          </select>
        </div>

        {activeFilterCount > 0 ? (
          <Button
            type="button"
            variant="ghost"
            onClick={handleResetClick}
            className="px-2.5"
          >
            Reset
          </Button>
        ) : null}
      </div>

      {/* Mobile Drawer / Sheet */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#0A0A0A]/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="ai-drawer-enter max-h-[88vh] w-full overflow-y-auto rounded-t-[16px] border-t border-[#E5E7EB] bg-[#FFFFFF] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-lg font-semibold text-[#0A0A0A]">Filter</h2>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup"
                className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="m-filter-checkin" className="block text-xs font-medium text-[#525252]">
                    Check-in
                  </label>
                  <Input
                    id="m-filter-checkin"
                    type="date"
                    min={today}
                    value={checkIn}
                    onChange={(e) => handleCheckInChange(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="m-filter-checkout" className="block text-xs font-medium text-[#525252]">
                    Check-out
                  </label>
                  <Input
                    id="m-filter-checkout"
                    type="date"
                    min={checkIn ? addDaysToDateInput(checkIn, 1) : today}
                    value={checkOut}
                    onChange={(e) => handleCheckOutChange(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="m-filter-guests" className="block text-xs font-medium text-[#525252]">
                    Tamu
                  </label>
                  <select
                    id="m-filter-guests"
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                    className={cn(SELECT_CLASS, "tabular-nums")}
                  >
                    <option value="">Semua</option>
                    <option value="1">1 Tamu</option>
                    <option value="2">2 Tamu</option>
                    <option value="3">3 Tamu</option>
                    <option value="4">4 Tamu</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="m-filter-price" className="block text-xs font-medium text-[#525252]">
                    Harga
                  </label>
                  <select
                    id="m-filter-price"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className={cn(SELECT_CLASS, "tabular-nums")}
                  >
                    {PRICE_OPTIONS.map((opt) => (
                      <option key={opt.value || "all"} value={opt.value}>
                        {opt.value ? `≤ ${opt.label}` : opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="m-filter-sort" className="block text-xs font-medium text-[#525252]">
                  Urutkan
                </label>
                <select
                  id="m-filter-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className={SELECT_CLASS}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value || "default"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {renderFacilityChips()}

              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleResetClick}
                  className="flex-1"
                >
                  Reset
                </Button>
                <Button type="submit" className="flex-1">
                  Cari
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Desktop Inline Bar */}
      <form
        onSubmit={handleSubmit}
        className="hidden lg:block rounded-[12px] border border-[#E5E7EB] bg-[#FFFFFF] p-4 space-y-4"
      >
        <div className="grid grid-cols-12 items-end gap-3">
          <div className="col-span-2 space-y-1.5">
            <label htmlFor="filter-checkin" className="block text-xs font-medium text-[#525252]">
              Check-in
            </label>
            <Input
              id="filter-checkin"
              type="date"
              min={today}
              value={checkIn}
              onChange={(e) => handleCheckInChange(e.target.value)}
            />
          </div>

          <div className="col-span-2 space-y-1.5">
            <label htmlFor="filter-checkout" className="block text-xs font-medium text-[#525252]">
              Check-out
            </label>
            <Input
              id="filter-checkout"
              type="date"
              min={checkIn ? addDaysToDateInput(checkIn, 1) : today}
              value={checkOut}
              onChange={(e) => handleCheckOutChange(e.target.value)}
            />
          </div>

          <div className="col-span-2 space-y-1.5">
            <label htmlFor="filter-guests" className="block text-xs font-medium text-[#525252]">
              Tamu
            </label>
            <select
              id="filter-guests"
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
              className={cn(SELECT_CLASS, "tabular-nums")}
            >
              <option value="">Semua</option>
              <option value="1">1 Tamu</option>
              <option value="2">2 Tamu</option>
              <option value="3">3 Tamu</option>
              <option value="4">4 Tamu</option>
            </select>
          </div>

          <div className="col-span-2 space-y-1.5">
            <label htmlFor="filter-price" className="block text-xs font-medium text-[#525252]">
              Harga
            </label>
            <select
              id="filter-price"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className={cn(SELECT_CLASS, "tabular-nums")}
            >
              {PRICE_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.value ? `≤ ${opt.label}` : opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 space-y-1.5">
            <label htmlFor="filter-sort" className="block text-xs font-medium text-[#525252]">
              Urutkan
            </label>
            <select
              id="filter-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className={SELECT_CLASS}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value || "default"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 flex items-center justify-end gap-2">
            <Button type="submit" className="flex-1">
              Cari
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={handleResetClick}
              className="px-3"
            >
              Reset
            </Button>
          </div>
        </div>

        {renderFacilityChips()}
      </form>
    </div>
  );
}
