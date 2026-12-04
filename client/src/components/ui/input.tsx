import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", hasError = false, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          "flex h-11 lg:h-10 w-full rounded-[8px] border bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] placeholder:text-[#9CA3AF]",
          "transition-colors duration-150",
          "focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20",
          "disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#525252]",
          hasError ? "border-[#B91C1C]" : "border-[#E5E7EB]",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
