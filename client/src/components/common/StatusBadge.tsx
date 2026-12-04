import { Badge, type BadgeProps } from "@/components/ui/badge";

export type HosteliaStatus =
  | "available"
  | "unavailable"
  | "full"
  | "active"
  | "maintenance"
  | "pending_payment"
  | "pending"
  | "confirmed"
  | "paid"
  | "checked_in"
  | "completed"
  | "cancelled"
  | "failed"
  | "expired";

const STATUS_MAP: Record<
  HosteliaStatus,
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  available: { label: "Tersedia", variant: "success" },
  unavailable: { label: "Penuh", variant: "danger" },
  full: { label: "Penuh", variant: "danger" },
  active: { label: "Aktif", variant: "success" },
  maintenance: { label: "Perbaikan", variant: "danger" },
  pending_payment: { label: "Menunggu", variant: "warning" },
  pending: { label: "Menunggu", variant: "warning" },
  confirmed: { label: "Lunas", variant: "success" },
  paid: { label: "Lunas", variant: "success" },
  checked_in: { label: "Menginap", variant: "primary" },
  completed: { label: "Selesai", variant: "success" },
  cancelled: { label: "Batal", variant: "danger" },
  failed: { label: "Batal", variant: "danger" },
  expired: { label: "Expired", variant: "danger" },
};

export interface StatusBadgeProps {
  status: HosteliaStatus;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const config = STATUS_MAP[status] ?? { label: status, variant: "default" as const };
  return (
    <Badge variant={config.variant} className={className}>
      {label ?? config.label}
    </Badge>
  );
}
