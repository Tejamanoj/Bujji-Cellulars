import type { ReactNode } from "react";
import { cn } from "@/lib/utilities/cn";

interface BadgeProps {
  children: ReactNode;
  variant?: "blue" | "neutral" | "success";
  className?: string;
}

export function Badge({
  children,
  variant = "blue",
  className,
}: BadgeProps) {
  const styles = {
    blue: "bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/15",
    neutral: "bg-[#F4F6FA] text-[#64748B] border-[#E5E7EB]",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
