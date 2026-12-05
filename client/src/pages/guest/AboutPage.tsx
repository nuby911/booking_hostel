import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
} from "lucide-react";
import type { GuestOutletContext } from "@/components/layout/GuestLayout";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { HostelInfo } from "@/types";

function splitPolicies(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n|;/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter(Boolean);
}

export function AboutPage() {
  const outletCtx = useOutletContext<GuestOutletContext | null>();
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["hostel-info"],
    queryFn: () => api.get<HostelInfo>("/hostel/info"),
    staleTime: 5 * 60 * 1000,
  });

  const settings = data?.data?.settings ?? null;
  const faqs = (data?.data?.faqs ?? []).filter((f) => f.isActive);
  const policies = splitPolicies(settings?.policies);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1000px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonBox className="h-8 w-36" />
        <SkeletonBox className="h-16 w-full max-w-[640px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="space-y-2 p-5">
            <SkeletonBox className="h-4 w-20" />
            <SkeletonBox className="h-6 w-24" />
          </Card>
          <Card className="space-y-2 p-5">
            <SkeletonBox className="h-4 w-20" />
            <SkeletonBox className="h-6 w-24" />
          </Card>
          <Card className="space-y-2 p-5">
            <SkeletonBox className="h-4 w-20" />
            <SkeletonBox className="h-6 w-32" />
          </Card>
        </div>
        <Card className="space-y-3 p-5">
          <SkeletonBox className="h-10 w-full" />
          <SkeletonBox className="h-10 w-full" />
          <SkeletonBox className="h-10 w-full" />
        </Card>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-[640px] px-4 py-12 sm:px-6">
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm font-medium text-[#0A0A0A]">
            Gagal memuat informasi
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      </div>
    );
  }

  const hostelName = settings?.hostelName ?? "HOSTELIA";

  return (
    <div className="mx-auto max-w-[1000px] space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* 1. Profil Singkat */}
      <section className="space-y-3 border-b border-[#E5E7EB] pb-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#0A0A0A] sm:text-3xl">
                Tentang
              </h1>
              <span
                className="h-2 w-2 rounded-full bg-[#2563EB]"
                aria-hidden="true"
              />
            </div>
            <p className="text-sm font-semibold text-[#525252]">{hostelName}</p>
          </div>

          <div className="flex items-center gap-2">
            {outletCtx?.openAi ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={outletCtx.openAi}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>Asisten AI</span>
              </Button>
            ) : null}
            <Link
              to="/rooms"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Kamar
            </Link>
          </div>
        </div>

        {settings?.description ? (
          <p className="max-w-[680px] text-sm leading-relaxed text-[#0A0A0A]">
            {settings.description}
          </p>
        ) : null}
      </section>

      {/* 2. Info Utama */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="space-y-2 p-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#525252]">
            <Clock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span>Check-in</span>
          </div>
          <p className="text-2xl font-bold text-[#0A0A0A] tabular-nums">
            {settings?.checkinTime ?? "14:00"}
          </p>
        </Card>

        <Card className="space-y-2 p-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#525252]">
            <Clock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span>Check-out</span>
          </div>
          <p className="text-2xl font-bold text-[#0A0A0A] tabular-nums">
            {settings?.checkoutTime ?? "12:00"}
          </p>
        </Card>

        <Card className="space-y-2 p-5">
          <p className="text-xs font-medium text-[#525252]">Kontak</p>
          <div className="space-y-1.5 text-xs text-[#0A0A0A]">
            <p className="inline-flex items-center gap-2 tabular-nums">
              <Phone
                className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                aria-hidden="true"
              />
              <span>{settings?.phone ?? "-"}</span>
            </p>
            <p className="flex items-center gap-2 break-all">
              <Mail
                className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                aria-hidden="true"
              />
              <span>{settings?.email ?? "-"}</span>
            </p>
            <p className="flex items-start gap-2 text-[#525252]">
              <MapPin
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                aria-hidden="true"
              />
              <span>{settings?.address ?? "-"}</span>
            </p>
          </div>
        </Card>
      </section>

      {/* 3. Kebijakan */}
      {policies.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
            Kebijakan
          </h2>
          <Card className="p-5 sm:p-6">
            <ul className="space-y-2.5 text-sm text-[#0A0A0A]">
              {policies.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563EB]"
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : null}

      {/* 4. FAQ Accordion */}
      {faqs.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
              FAQ
            </h2>
            {outletCtx?.openAi ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={outletCtx.openAi}
              >
                Asisten AI
              </Button>
            ) : null}
          </div>

          <Card className="divide-y divide-[#E5E7EB] overflow-hidden">
            {faqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenFaqId((prev) => (prev === faq.id ? null : faq.id))
                    }
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-[-2px]"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge variant="default" className="shrink-0">
                        {faq.category}
                      </Badge>
                      <span className="text-sm font-semibold text-[#0A0A0A]">
                        {faq.question}
                      </span>
                    </div>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[#525252] transition-transform duration-200",
                        isOpen ? "rotate-180 text-[#2563EB]" : "",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen ? (
                    <div className="border-t border-[#E5E7EB] bg-[#F8FAFC] px-5 py-4 text-sm leading-relaxed text-[#525252]">
                      {faq.answer}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </Card>
        </section>
      ) : null}
    </div>
  );
}
