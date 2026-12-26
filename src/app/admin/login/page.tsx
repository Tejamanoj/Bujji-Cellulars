"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mfaStep) {
        const res = await fetch("/api/auth/mfa/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: mfaCode }),
        });
        const data = (await res.json()) as {
          user?: { role?: string };
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Invalid authenticator or recovery code.");
          return;
        }
        router.push("/admin/dashboard");
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        user?: { role?: string };
        mfaRequired?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        return;
      }
      if (data.mfaRequired) {
        setMfaStep(true);
        setMfaCode("");
        return;
      }
      if (!["ADMIN", "SHOP_OWNER", "SUPER_ADMIN"].includes(data.user?.role ?? "")) {
        setError("This account does not have administrator privileges.");
        return;
      }
      router.push("/admin/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Storefront
        </Link>

        <div className="mt-6 text-center">
          <div className="relative mx-auto h-16 w-16 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
            <Image
              src="/images/bujji-logo.jpg"
              alt="Bujji Cellulars Logo"
              fill
              sizes="64px"
              className="object-contain p-1"
            />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#111827]">
            Admin Sign In
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Authorized Bujji Cellulars administrators only.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mfaStep ? (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                Authenticator or Recovery Code
              </label>
              <input
                type="text"
                required
                autoFocus
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456 or XXXX-XXXX"
                className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-center font-mono text-base tracking-widest focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setMfaStep(false);
                  setError("");
                }}
                className="mt-2 text-xs font-medium text-[#2563EB] hover:underline"
              >
                Use a different account
              </button>
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#111827]">
                    Password
                  </label>
                  <Link
                    href="/reset-password"
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="w-full"
          >
            {submitting
              ? "Verifying..."
              : mfaStep
                ? "Verify Code & Sign In"
                : "Sign In to Dashboard"}
          </Button>
        </form>
      </div>
    </div>
  );
}
