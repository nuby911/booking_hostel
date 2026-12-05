import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Mail, MapPin, Phone } from "lucide-react";
import { api } from "@/lib/api";
import type { HostelInfo } from "@/types";

const FALLBACK_INFO = {
  hostelName: "HOSTELIA",
  address: "Jl. Diponegoro No. 48, Bandung",
  phone: "022-87654321",
  email: "halo@hostelia.id",
};

export function Footer() {
  const { data } = useQuery({
    queryKey: ["hostel-info"],
    queryFn: () => api.get<HostelInfo>("/hostel/info"),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const settings = data?.data?.settings;
  const hostelName = settings?.hostelName || FALLBACK_INFO.hostelName;
  const address = settings?.address || FALLBACK_INFO.address;
  const phone = settings?.phone || FALLBACK_INFO.phone;
  const email = settings?.email || FALLBACK_INFO.email;

  return (
    <footer className="no-print border-t border-[#E5E7EB] bg-[#FFFFFF]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#0A0A0A]">
            <span>{hostelName}</span>
            <span className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden="true" />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#525252]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#525252]" aria-hidden="true" />
              <span>{address}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Phone className="h-3.5 w-3.5 shrink-0 text-[#525252]" aria-hidden="true" />
              <span>{phone}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 shrink-0 text-[#525252]" aria-hidden="true" />
              <span>{email}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-4 text-xs text-[#525252]">
          <Link
            to="/about"
            className="font-medium text-[#2563EB] hover:text-[#1D4ED8]"
          >
            Tentang
          </Link>
          <span>© 2026 HOSTELIA</span>
        </div>
      </div>
    </footer>
  );
}
