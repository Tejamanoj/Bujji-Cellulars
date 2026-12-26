import { Suspense, type ReactNode } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { MobileBottomNav } from "@/components/navigation/MobileBottomNav";
import { SplashScreen } from "@/components/pwa/SplashScreen";

export default function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white overflow-x-clip">
      <Suspense fallback={null}>
        <SplashScreen />
      </Suspense>
      <Navbar />
      <main className="flex-1 pb-24 lg:pb-0">{children}</main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
      <Suspense fallback={null}>
        <MobileBottomNav />
      </Suspense>
    </div>
  );
}
