import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BedDouble,
  CalendarCheck2,
  CreditCard,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/rooms", label: "Kamar", icon: BedDouble, end: false },
  { to: "/admin/facilities", label: "Fasilitas", icon: Sparkles, end: false },
  { to: "/admin/reservations", label: "Reservasi", icon: CalendarCheck2, end: false },
  { to: "/admin/payments", label: "Pembayaran", icon: CreditCard, end: false },
  { to: "/admin/reviews", label: "Ulasan", icon: Star, end: false },
  { to: "/admin/faqs", label: "FAQ", icon: HelpCircle, end: false },
  { to: "/admin/reports", label: "Laporan", icon: BarChart3, end: false },
  { to: "/admin/settings", label: "Pengaturan", icon: Settings, end: false },
  { to: "/admin/enterprise", label: "Enterprise", icon: ShieldCheck, end: false },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const currentItem =
    ADMIN_NAV.find((item) =>
      item.end
        ? location.pathname === item.to
        : location.pathname.startsWith(item.to),
    ) ?? ADMIN_NAV[0];

  const renderSidebarBody = () => (
    <div className="flex h-full flex-col bg-[#FFFFFF]">
      <div className="flex h-14 items-center justify-between border-b border-[#E5E7EB] px-5 lg:h-16">
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#0A0A0A]"
        >
          <span>HOSTELIA</span>
          <span className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Tutup menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[#525252] hover:bg-[#F8FAFC] lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Menu Admin">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[42px] items-center gap-3 rounded-[8px] px-3 text-sm font-medium transition-colors duration-100",
                  "focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2",
                  isActive
                    ? "bg-[#EFF6FF] text-[#2563EB] font-semibold"
                    : "text-[#0A0A0A] hover:bg-[#F8FAFC]",
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-[#E5E7EB] p-3">
        <Link
          to="/"
          className="flex min-h-[40px] items-center gap-3 rounded-[8px] px-3 text-sm font-medium text-[#525252] transition-colors duration-100 hover:bg-[#F8FAFC] hover:text-[#0A0A0A]"
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Website</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[40px] w-full items-center gap-3 rounded-[8px] px-3 text-left text-sm font-medium text-[#B91C1C] transition-colors duration-100 hover:bg-[#FEF2F2]"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="print-shell flex min-h-screen bg-[#FFFFFF] text-[#0A0A0A]">
      {/* Desktop Fixed Left Sidebar (240px) */}
      <aside className="no-print hidden w-[240px] shrink-0 border-r border-[#E5E7EB] lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Tutup latar menu"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-[#0A0A0A]/40"
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] border-r border-[#E5E7EB] bg-[#FFFFFF]">
            {renderSidebarBody()}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[240px]">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#E5E7EB] text-[#0A0A0A] hover:bg-[#F8FAFC] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold text-[#0A0A0A]">
              {currentItem.label}
            </span>
          </div>

          <span className="max-w-[160px] truncate text-xs font-medium text-[#525252]">
            {user?.name ?? "Admin"}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
