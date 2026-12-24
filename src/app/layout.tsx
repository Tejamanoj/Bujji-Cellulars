import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppMotionProvider } from "@/components/ui/MotionPrimitives";
import { CartProvider } from "@/components/cart/CartProvider";
import { InstallAppPopup } from "@/components/pwa/InstallAppPopup";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#2563EB",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "Bujji Cellulars | Smartphones, Electronics & Mobile Repairs",
    template: "%s | Bujji Cellulars",
  },
  description:
    "Your trusted digital store for flagship smartphones, mobile accessories, expert mobile repairs, inverters, batteries, refrigerators, and smart TVs.",
  appleWebApp: {
    capable: true,
    title: "Bujji",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-[#111827] selection:bg-[#2563EB]/15 selection:text-[#2563EB]">
        <AppMotionProvider>
          <CartProvider>
            {children}
            <Suspense fallback={null}>
              <InstallAppPopup />
            </Suspense>
          </CartProvider>
        </AppMotionProvider>
      </body>
    </html>
  );
}
