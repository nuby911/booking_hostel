import { NavLink } from "react-router-dom";
import {
  BedDouble,
  ClipboardList,
  Home,
  LogIn,
  MessageSquare,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export interface MobileBottomNavProps {
  onOpenAi?: () => void;
  aiOpen?: boolean;
}

export function MobileBottomNav({
  onOpenAi,
  aiOpen = false,
}: MobileBottomNavProps) {
  const { isAuthenticated } = useAuth();

  return (
    <nav
      className="no-print fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#E5E7EB] bg-[#FFFFFF] lg:hidden"
      aria-label="Navigasi bawah"
    >
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-around px-2">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
              isActive ? "text-[#2563EB]" : "text-[#525252]",
            )
          }
        >
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>Beranda</span>
        </NavLink>

        <NavLink
          to="/rooms"
          className={({ isActive }) =>
            cn(
              "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
              isActive && !aiOpen ? "text-[#2563EB]" : "text-[#525252]",
            )
          }
        >
          <BedDouble className="h-5 w-5" aria-hidden="true" />
          <span>Kamar</span>
        </NavLink>

        <button
          type="button"
          onClick={onOpenAi}
          aria-label="Asisten AI"
          className={cn(
            "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors duration-150",
            "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
            aiOpen ? "text-[#2563EB]" : "text-[#525252]",
          )}
        >
          <MessageSquare className="h-5 w-5" aria-hidden="true" />
          <span>AI</span>
        </button>

        <NavLink
          to="/my-reservations"
          className={({ isActive }) =>
            cn(
              "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
              isActive ? "text-[#2563EB]" : "text-[#525252]",
            )
          }
        >
          <ClipboardList className="h-5 w-5" aria-hidden="true" />
          <span>Riwayat</span>
        </NavLink>

        {isAuthenticated ? (
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              cn(
                "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors duration-150",
                "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                isActive ? "text-[#2563EB]" : "text-[#525252]",
              )
            }
          >
            <User className="h-5 w-5" aria-hidden="true" />
            <span>Profil</span>
          </NavLink>
        ) : (
          <NavLink
            to="/login"
            className={({ isActive }) =>
              cn(
                "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors duration-150",
                "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                isActive ? "text-[#2563EB]" : "text-[#525252]",
              )
            }
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            <span>Masuk</span>
          </NavLink>
        )}
      </div>
    </nav>
  );
}
