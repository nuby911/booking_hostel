import {
  Archive,
  Bath,
  BedDouble,
  Car,
  Check,
  Coffee,
  Droplets,
  KeyRound,
  Laptop,
  ShieldCheck,
  Sun,
  Tv,
  Utensils,
  Wifi,
  Wind,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  wifi: Wifi,
  wind: Wind,
  bath: Bath,
  tv: Tv,
  laptop: Laptop,
  droplets: Droplets,
  sun: Sun,
  archive: Archive,
  car: Car,
  coffee: Coffee,
  utensils: Utensils,
  bed: BedDouble,
  key: KeyRound,
  shield: ShieldCheck,
  check: Check,
};

export const FACILITY_ICON_OPTIONS = Object.keys(ICON_MAP);

export function FacilityIcon({
  name,
  className = "h-4 w-4",
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name.toLowerCase()] ?? Check;
  return <Icon className={className} aria-hidden="true" />;
}
