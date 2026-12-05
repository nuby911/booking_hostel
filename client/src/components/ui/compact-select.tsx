import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CompactSelectOption {
  value: string;
  label: string;
}

export interface CompactSelectProps {
  id?: string;
  value: string;
  options: CompactSelectOption[];
  onChange: (nextValue: string) => void;
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
}

export function CompactSelect({
  id,
  value,
  options,
  onChange,
  ariaLabel = "Pilih opsi",
  className,
  menuClassName,
}: CompactSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <input id={id} type="hidden" value={value} />
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-11 lg:h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 sm:px-3 text-left text-xs sm:text-sm text-[#0A0A0A] tabular-nums transition-colors duration-150 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20",
          className,
        )}
      >
        <span className="truncate">{selectedOption?.label ?? ""}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[#525252] transition-transform duration-150",
            open && "rotate-180 text-[#2563EB]",
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            "absolute left-0 top-full z-40 mt-1 max-h-48 w-full overflow-y-auto rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] py-1 shadow-[0_4px_12px_rgba(10,10,10,0.08)]",
            menuClassName,
          )}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value || "__empty__"}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs sm:text-sm tabular-nums transition-colors duration-100",
                  isSelected
                    ? "bg-[#EFF6FF] font-semibold text-[#2563EB]"
                    : "text-[#0A0A0A] hover:bg-[#F8FAFC]",
                )}
              >
                <span>{opt.label}</span>
                {isSelected ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
