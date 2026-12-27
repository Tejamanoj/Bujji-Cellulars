import type { HTMLAttributes, ReactNode } from "react";

export function AppMotionProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

// Keep the content visible before hydration, including on slow phones.
export function ScrollReveal({ delay: _delay, y: _y, ...props }: HTMLAttributes<HTMLDivElement> & { delay?: number; y?: number }) {
  return <div {...props} />;
}

export function HoverLiftCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`bc-product-card ${className ?? ""}`} {...props} />;
}
