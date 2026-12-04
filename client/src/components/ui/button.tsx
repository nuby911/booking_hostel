import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "btn-tactile inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] text-sm font-semibold cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        primary:
          "bg-[#2563EB] text-[#FFFFFF] border-0 hover:bg-[#1D4ED8] active:bg-[#1E40AF] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF]",
        outline:
          "bg-[#FFFFFF] text-[#2563EB] border-[1.5px] border-[#2563EB] hover:bg-[#EFF6FF] active:bg-[#DBEAFE] disabled:bg-[#FFFFFF] disabled:text-[#9CA3AF] disabled:border-[#E5E7EB]",
        ghost:
          "bg-transparent text-[#2563EB] border-0 hover:bg-[#EFF6FF] active:bg-[#DBEAFE] disabled:text-[#9CA3AF]",
        destructive:
          "bg-[#FFFFFF] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] active:bg-[#FEE2E2] disabled:bg-[#FFFFFF] disabled:text-[#9CA3AF] disabled:border-[#E5E7EB]",
      },
      size: {
        default: "h-11 lg:h-10 px-4",
        sm: "h-9 px-3 text-[13px]",
        lg: "h-11 px-5",
        icon: "h-11 w-11 lg:h-10 lg:w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading = false, disabled, children, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
