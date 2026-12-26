"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Eye, EyeOff, ArrowRight, LoaderCircle } from "lucide-react";
import styles from "../../(store)/account/login.module.css";
import { Button } from "@/components/ui/Button";

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<p role="status" className="p-8 text-center">Loading sign-in…</p>}>
      <AdminLoginForm />
    </Suspense>
  );
}

function AdminLoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  // This flag only opens the form. The server verifies the challenge cookie and code.
  const [mfaStep, setMfaStep] = useState(params.get("step") === "verify");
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
        window.location.replace("/admin/dashboard");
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
        setShowPassword(false);
        setMfaStep(true);
        setMfaCode("");
        return;
      }
      if (!["ADMIN", "SHOP_OWNER", "SUPER_ADMIN"].includes(data.user?.role ?? "")) {
        setError("This account does not have administrator privileges.");
        return;
      }
      window.location.replace("/admin/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className={`${styles.screen} ${styles.staff}`}>
      <div className={styles.brand}>
        <Image src="/bc-glass.webp" width={594} height={338} unoptimized alt="Bujji Cellulars"
          className={styles.logo} />
        <div className={styles.wordmark}>Bujji <span>Cellulars</span></div>
        <p>Mobiles &amp; electronics · Dachepalli</p>
      </div>
      <div className={styles.panel}>
        <div className={styles.heading}>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">
            {mfaStep ? "Verify your identity" : "Admin Sign In"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {mfaStep ? "Enter your authenticator or recovery code." : "For Bujji Cellulars staff only."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mfaStep ? (
            <div>
              <label htmlFor="admin-code" className="mb-1.5 block text-sm font-semibold text-[#111827]">
                Authenticator or Recovery Code
              </label>
              <input id="admin-code"
                type="text" autoComplete="one-time-code"
                required
                autoFocus
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456 or XXXX-XXXX"
                className="h-12 w-full rounded-lg border border-slate-300 px-3.5 text-center font-mono text-base tracking-widest focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  window.history.replaceState(null, "", "/admin/login");
                  setMfaCode("");
                  setMfaStep(false);
                  setError("");
                }}
                className="mt-2 text-sm font-medium text-[#2563EB] hover:underline"
              >
                Use a different account
              </button>
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-sm font-semibold text-[#111827]">
                  Admin Email
                </label>
                <input id="admin-email"
                  type="email" autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="admin-password" className="block text-sm font-semibold text-[#111827]">
                    Password
                  </label>
                  <Link
                    href="/reset-password"
                    className="text-sm font-medium text-[#2563EB] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input id="admin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="h-12 w-full rounded-lg border border-slate-300 pl-3.5 pr-12 text-base focus:border-[#2563EB] focus:outline-none"
                  />
                  <button type="button" aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(value => !value)}
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-600">
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>
            </>
          )}

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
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
            {submitting ? <LoaderCircle size={18} className="motion-safe:animate-spin" /> : <ArrowRight size={18} />}
          </Button>
        </form>
        <Link href="/" className="mt-5 flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700">
          <ArrowLeft size={16} /> Back to Storefront
        </Link>
      </div>
    </main>
  );
}
