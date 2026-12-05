import { useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AIChatWidget } from "@/components/ai/AIChatWidget";
import { GuestNavbar } from "@/components/layout/GuestNavbar";
import { Footer } from "@/components/layout/Footer";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { cn } from "@/lib/utils";

export interface GuestOutletContext {
  openAi: () => void;
}

export interface GuestLayoutProps {
  children?: ReactNode;
}

export function GuestLayout({ children }: GuestLayoutProps) {
  const { pathname } = useLocation();
  const isRoomDetail = /^\/rooms\/[^/]+$/.test(pathname);
  const [aiOpen, setAiOpen] = useState(false);

  return (
    <div
      className={cn(
        "print-shell flex min-h-screen flex-col bg-[#FFFFFF] text-[#0A0A0A]",
        isRoomDetail ? "pb-36 lg:pb-0" : "pb-20 lg:pb-0",
      )}
    >
      <GuestNavbar />
      <main className="flex-1">
        {children ?? <Outlet context={{ openAi: () => setAiOpen(true) } satisfies GuestOutletContext} />}
      </main>
      <Footer />
      <MobileBottomNav aiOpen={aiOpen} onOpenAi={() => setAiOpen(true)} />
      <AIChatWidget open={aiOpen} onOpenChange={setAiOpen} />
    </div>
  );
}
