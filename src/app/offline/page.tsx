"use client";

import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center shadow-sm space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
          <WifiOff className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            You&apos;re Offline
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
            Please check your internet connection to complete checkout, manage
            repairs, or view live stock. Previously cached prices and
            availability may be outdated.
          </p>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" />
            Try Again
          </Button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-5 text-sm font-medium text-[#111827] hover:bg-[#F4F6FA]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
