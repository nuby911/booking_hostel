import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-[#F8FAFC] text-[#0A0A0A] border-[#E5E7EB]",
        primary: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
        success: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
        warning: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
        danger: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
