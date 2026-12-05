import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useFacilities, useRooms } from "@/hooks/useRooms";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { FacilityIcon, RoomCard } from "@/components/rooms/RoomCard";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { CompactSelect } from "@/components/ui/compact-select";
import { Input } from "@/components/ui/input";
import { addDaysToDateInput, diffNights, toDateInputValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Facility } from "@/types";

const HERO_SLIDES = [
  {
    src: "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1600&q=80",
    alt: "Kamar privat HOSTELIA bernuansa terang dan bersih",
  },
  {
    src: "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1600&q=80",
    alt: "Kamar privat Deluxe Queen HOSTELIA",
  },
  {
    src: "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1600&q=80",
    alt: "Interior kamar privat HOSTELIA yang nyaman",
  },
];

const FALLBACK_FACILITIES: Facility[] = [
  { id: 1, name: "Wi-Fi", icon: "wifi" },
  { id: 2, name: "AC", icon: "wind" },
  { id: 3, name: "Kamar Mandi Dalam", icon: "bath" },
  { id: 4, name: "Smart TV", icon: "tv" },
  { id: 5, name: "Meja Kerja", icon: "laptop" },
  { id: 6, name: "Air Hangat", icon: "droplets" },
  { id: 7, name: "Balkon", icon: "sun" },
  { id: 8, name: "Lemari", icon: "archive" },
];

const HERO_GUEST_OPTIONS = [
  { value: "1", label: "1 Tamu" },
  { value: "2", label: "2 Tamu" },
  { value: "3", label: "3 Tamu" },
  { value: "4", label: "4 Tamu" },
];

export function HomePage() {
  const navigate = useNavigate();
  const today = toDateInputValue(new Date());

  const [slideIndex, setSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isDocumentHidden, setIsDocumentHidden] = useState(false);

  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("2");

  const { data: rooms, isLoading: roomsLoading, isError: roomsError } = useRooms();
  const { data: facilities } = useFacilities();

  const roomsReveal = useScrollReveal<HTMLElement>();
  const facilitiesReveal = useScrollReveal<HTMLElement>();

  useEffect(() => {
    const handleVisibility = () => {
      setIsDocumentHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (isPaused || isDocumentHidden) return;
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduced) return;

    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);

    return () => window.clearInterval(timer);
  }, [isPaused, isDocumentHidden]);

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

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (checkIn && checkOut && diffNights(checkIn, checkOut) > 0) {
      params.set("checkIn", checkIn);
      params.set("checkOut", checkOut);
    }
    if (guests) {
      params.set("guests", guests);
    }
    const qs = params.toString();
    navigate(qs ? `/rooms?${qs}` : "/rooms");
  };

  const featuredRooms = (rooms ?? []).slice(0, 6);
  const displayFacilities =
    facilities && facilities.length > 0 ? facilities.slice(0, 8) : FALLBACK_FACILITIES;

  return (
    <div className="mx-auto max-w-[1200px] space-y-12 px-4 py-6 sm:space-y-16 sm:px-6 sm:py-8 lg:px-8">
      {/* Hero Section */}
      <section
        aria-label="Hero"
        className="relative z-20 rounded-[12px] border border-[#E5E7EB] bg-[#0A0A0A]"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
      >
        <div className="relative min-h-[420px] sm:min-h-[460px] lg:min-h-[500px] w-full">
          <div className="absolute inset-0 overflow-hidden rounded-[12px]" aria-hidden="true">
            {HERO_SLIDES.map((slide, idx) => (
              <img
                key={slide.src}
                src={slide.src}
                alt={slide.alt}
                className={cn(
                  "hero-slide h-full w-full object-cover",
                  idx === slideIndex ? "is-active" : "",
                )}
              />
            ))}

            {/* Solid Flat Scrim (Zero Gradients) */}
            <div className="absolute inset-0 bg-[#0A0A0A]/45" />
          </div>

          <div className="relative z-10 flex min-h-[420px] sm:min-h-[460px] lg:min-h-[500px] flex-col justify-between p-5 sm:p-8 lg:p-10">
            <div className="max-w-xl space-y-2 pt-2 sm:pt-4">
              <h1 className="text-[26px] leading-[34px] sm:text-[36px] sm:leading-[44px] font-bold tracking-[-0.02em] text-[#FFFFFF]">
                HOSTELIA
              </h1>
              <p className="text-sm sm:text-base font-medium text-[#FFFFFF]">
                Find Your Room. Book Your Stay.
              </p>
            </div>

            <form
              onSubmit={handleSearch}
              className="mt-6 w-full rounded-[12px] border border-[#FFFFFF]/60 bg-[#FFFFFF]/65 p-3.5 backdrop-blur-md sm:p-5 lg:border-[#E5E7EB] lg:bg-[#FFFFFF] lg:backdrop-blur-none"
            >
              <div className="grid grid-cols-2 items-end gap-2.5 sm:gap-3 lg:grid-cols-12">
                <div className="min-w-0 space-y-1.5 lg:col-span-3">
                  <label
                    htmlFor="hero-checkin"
                    className="block text-xs font-semibold text-[#0A0A0A] lg:font-medium lg:text-[#525252]"
                  >
                    Check-in
                  </label>
                  <Input
                    id="hero-checkin"
                    type="date"
                    min={today}
                    value={checkIn}
                    onChange={(e) => handleCheckInChange(e.target.value)}
                    className="border-[#FFFFFF]/70 bg-[#FFFFFF]/75 px-2.5 text-xs sm:px-3 sm:text-sm lg:border-[#E5E7EB] lg:bg-[#FFFFFF]"
                  />
                </div>

                <div className="min-w-0 space-y-1.5 lg:col-span-3">
                  <label
                    htmlFor="hero-checkout"
                    className="block text-xs font-semibold text-[#0A0A0A] lg:font-medium lg:text-[#525252]"
                  >
                    Check-out
                  </label>
                  <Input
                    id="hero-checkout"
                    type="date"
                    min={checkIn ? addDaysToDateInput(checkIn, 1) : today}
                    value={checkOut}
                    onChange={(e) => handleCheckOutChange(e.target.value)}
                    className="border-[#FFFFFF]/70 bg-[#FFFFFF]/75 px-2.5 text-xs sm:px-3 sm:text-sm lg:border-[#E5E7EB] lg:bg-[#FFFFFF]"
                  />
                </div>

                <div className="min-w-0 space-y-1.5 lg:col-span-3">
                  <label
                    htmlFor="hero-guests"
                    className="block text-xs font-semibold text-[#0A0A0A] lg:font-medium lg:text-[#525252]"
                  >
                    Tamu
                  </label>
                  <CompactSelect
                    id="hero-guests"
                    value={guests}
                    options={HERO_GUEST_OPTIONS}
                    onChange={setGuests}
                    ariaLabel="Tamu"
                    className="border-[#FFFFFF]/70 bg-[#FFFFFF]/75 lg:border-[#E5E7EB] lg:bg-[#FFFFFF]"
                  />
                </div>

                <div className="min-w-0 lg:col-span-3">
                  <Button type="submit" className="w-full">
                    Cari
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Featured Rooms Section */}
      <section
        ref={roomsReveal.ref}
        className={cn(
          "reveal-once space-y-6",
          roomsReveal.isVisible ? "is-visible" : "",
        )}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[20px] leading-[28px] lg:text-[24px] lg:leading-[32px] font-semibold tracking-[-0.01em] text-[#0A0A0A]">
            Kamar
          </h2>
          <Link
            to="/rooms"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "px-3")}
          >
            <span>Lihat Semua</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {roomsLoading ? (
          <LoadingSkeleton variant="cards" count={3} />
        ) : roomsError || featuredRooms.length === 0 ? (
          <EmptyState
            title="Belum ada kamar tersedia"
            actionLabel="Lihat Semua"
            onAction={() => navigate("/rooms")}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredRooms.map((room) => (
              <RoomCard key={room.id} room={room} />
            ))}
          </div>
        )}
      </section>

      {/* Facilities Section */}
      <section
        ref={facilitiesReveal.ref}
        className={cn(
          "reveal-once space-y-6 pb-4",
          facilitiesReveal.isVisible ? "is-visible" : "",
        )}
      >
        <h2 className="text-[20px] leading-[28px] lg:text-[24px] lg:leading-[32px] font-semibold tracking-[-0.01em] text-[#0A0A0A]">
          Fasilitas
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
          {displayFacilities.map((facility) => (
            <div
              key={facility.id}
              className="flex items-center gap-3 rounded-[12px] border border-[#E5E7EB] bg-[#FFFFFF] p-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#EFF6FF] text-[#2563EB]">
                <FacilityIcon icon={facility.icon} className="h-5 w-5" />
              </div>
              <span className="text-sm font-medium text-[#0A0A0A] leading-5">
                {facility.name}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default HomePage;
