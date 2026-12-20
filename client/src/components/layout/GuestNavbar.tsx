import { Link, NavLink, useNavigate } from "react-router-dom";
import { LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function GuestNavbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <header className="no-print sticky top-0 z-40 h-14 lg:h-16 w-full border-b border-[#E5E7EB] bg-[#FFFFFF]">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 rounded-[6px]"
        >
          <span>HOSTELIA</span>
          <span className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden="true" />
        </Link>

        <nav className="hidden lg:flex items-center gap-6" aria-label="Navigasi utama">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                "text-sm font-medium transition-colors duration-150 px-2 py-1 rounded-[6px] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                isActive ? "text-[#2563EB] font-semibold" : "text-[#525252] hover:text-[#0A0A0A]",
              )
            }
          >
            Beranda
          </NavLink>
          <NavLink
            to="/rooms"
            className={({ isActive }) =>
              cn(
                "text-sm font-medium transition-colors duration-150 px-2 py-1 rounded-[6px] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                isActive ? "text-[#2563EB] font-semibold" : "text-[#525252] hover:text-[#0A0A0A]",
              )
            }
          >
            Kamar
          </NavLink>
          <NavLink
            to="/my-reservations"
            className={({ isActive }) =>
              cn(
                "text-sm font-medium transition-colors duration-150 px-2 py-1 rounded-[6px] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                isActive ? "text-[#2563EB] font-semibold" : "text-[#525252] hover:text-[#0A0A0A]",
              )
            }
          >
            Riwayat
          </NavLink>
          <NavLink
            to="/about"
            className={({ isActive }) =>
              cn(
                "text-sm font-medium transition-colors duration-150 px-2 py-1 rounded-[6px] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                isActive ? "text-[#2563EB] font-semibold" : "text-[#525252] hover:text-[#0A0A0A]",
              )
            }
          >
            Tentang
          </NavLink>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {isAuthenticated && user ? (
            <>
              {user.role === "admin" ? (
                <Link
                  to="/admin"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-10 px-3",
                  )}
                >
                  Admin
                </Link>
              ) : null}
              <NotificationBell />
              <Link
                to="/profile"
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm font-medium text-[#0A0A0A] hover:bg-[#F8FAFC] transition-colors duration-150",
                  "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                )}
              >
                <UserIcon className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
                <span className="max-w-[100px] sm:max-w-[140px] truncate">{user.name}</span>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="h-10 px-3"
                aria-label="Keluar"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "h-10 px-3.5 lg:px-4 text-[13px] lg:text-sm",
                )}
              >
                Masuk
              </Link>
              <Link
                to="/register"
                className={cn(
                  buttonVariants({ variant: "primary" }),
                  "h-10 px-3.5 lg:px-4 text-[13px] lg:text-sm",
                )}
              >
                Daftar
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
