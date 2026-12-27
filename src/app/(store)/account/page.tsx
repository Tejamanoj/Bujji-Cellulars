"use client";
import { paymentWindowMs } from "@/lib/payment-rules";
import { usePaymentClock } from "@/components/usePaymentClock";

import { registrationPhone, phoneFormatError } from "@/lib/registration-phone";
import AddressBook from "./AddressBook";
import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import GoogleButton from "./GoogleButton";
import styles from "./login.module.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import {
  consumePendingCartAction,
  getSafeInternalRedirect,
} from "@/lib/security/safe-redirect";
import {
  AlertCircle,
  LogOut,
  Package,
  ShieldCheck,
  Mail, LockKeyhole, Eye, EyeOff, ArrowRight, LoaderCircle,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  OrderRecord,
  RepairBookingRecord,
} from "@/types/domain";
import { formatINR } from "@/lib/utilities/cn";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface AccountUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: "CUSTOMER" | "ADMIN" | "SHOP_OWNER" | "SUPER_ADMIN";
}

export default function AccountPage() {
  const router = useRouter();
  const { addItem, setIsAuthenticated } = useCart();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const deadlines = orders.filter(order => order.status === "PENDING_PAYMENT" &&
    order.payment?.status === "AWAITING_PAYMENT").map(order => Date.parse(order.createdAt) + paymentWindowMs);
  const paymentNow = usePaymentClock(deadlines.join(","));
  const proofExpired = (order: OrderRecord) => order.payment?.status === "AWAITING_PAYMENT" &&
    paymentNow >= Date.parse(order.createdAt) + paymentWindowMs;
  const [repairs, setRepairs] = useState<RepairBookingRecord[]>([]);

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [phone, setPhone] = useState("");
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<"orders" | "repairs">(
    "orders"
  );
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [proofOrderId, setProofOrderId] = useState<string | null>(null);
  const [proofScreenshotUrl, setProofScreenshotUrl] = useState("");
  const [proofUtr, setProofUtr] = useState("");
  const [proofUploading, setProofUploading] = useState(false);
  const [proofSubmitting, setProofSubmitting] = useState(false);
  const [proofError, setProofError] = useState("");

  const handleUploadProofFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setProofError("Only JPG, JPEG, PNG, or WEBP images are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProofError("Screenshot must be 5 MB or smaller.");
      return;
    }
    setProofUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "payments");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setProofScreenshotUrl("");
        setProofError(data.error || "Upload failed. Please retry.");
      } else {
        setProofScreenshotUrl(data.url);
      }
    } catch {
      setProofScreenshotUrl("");
      setProofError("Network error during upload.");
    } finally {
      setProofUploading(false);
    }
  };

  const handleSubmitOrderProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofOrderId || !proofScreenshotUrl) return;
    setProofSubmitting(true);
    setProofError("");
    try {
      const res = await fetch(`/api/orders/${proofOrderId}/payment-proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          screenshotUrl: proofScreenshotUrl,
          upiReference: proofUtr.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setProofError(data.error || "Could not submit payment proof.");
      } else {
        setProofOrderId(null);
        setProofScreenshotUrl("");
        setProofUtr("");
        await loadAccount();
      }
    } finally {
      setProofSubmitting(false);
    }
  };

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = (await res.json()) as {
          user: AccountUser | null;
          orders: OrderRecord[];
          repairs: RepairBookingRecord[];
        };
        setUser(data.user);
        setOrders(data.orders || []);
        setRepairs(data.repairs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            user: AccountUser | null;
            orders: OrderRecord[];
            repairs: RepairBookingRecord[];
          } | null
        ) => {
          if (!active || !data) return;
          setUser(data.user);
          setOrders(data.orders || []);
          setRepairs(data.repairs || []);
        }
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const authenticate = async (credential?: string) => {
    if (submitting) return;
    setAuthError("");
    if (!credential && authTab === "register" && !registrationPhone(phone)) {
      setPhoneError(phoneFormatError);
      document.getElementById("customer-tel")?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const endpoint = credential ? "/api/auth/google" :
        authTab === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = credential ? { credential } :
        authTab === "login"
          ? { email, password }
          : { name, email, phone, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        field?: string;
        mfaRequired?: boolean;
        created?: boolean;
        user?: { role?: string };
      };
      if (!res.ok) {
        if (data.field === "phone" && data.error) {
          setPhoneError(data.error);
          document.getElementById("customer-tel")?.focus();
          return;
        }
        setAuthError(data.error || "Authentication failed.");
        return;
      }
      setPassword("");
      if (data.mfaRequired) {
        window.location.replace("/admin/login?step=verify");
        return;
      }
      if (credential ? data.created : authTab === "register") {
        try {
          window.localStorage.setItem("bc_existing_customer", "1");
          window.sessionStorage.setItem("bc_new_customer", "1");
        } catch {
          // Ignore storage errors
        }
        setIsAuthenticated(true);
        const pending = consumePendingCartAction();
        if (pending) {
          if (await addItem(pending)) { router.replace(`/products/${pending.slug}`); return; }
          const nextParam = new URLSearchParams(window.location.search).get("next");
          const target = pending.redirectCheckout
            ? "/checkout"
            : getSafeInternalRedirect(nextParam, `/products/${pending.slug}`);
          router.replace(target);
          return;
        }
        const next = new URLSearchParams(window.location.search).get("next");
        if (next) router.replace(getSafeInternalRedirect(next, "/"));
        else await loadAccount();
        return;
      }
      const role = data.user?.role;
      if (role === "CUSTOMER") {
        try {
          window.localStorage.setItem("bc_existing_customer", "1");
        } catch {
          // Ignore storage errors
        }
        setIsAuthenticated(true);
        const pending = consumePendingCartAction();
        if (pending) {
          if (await addItem(pending)) { router.replace(`/products/${pending.slug}`); return; }
          const nextParam = new URLSearchParams(window.location.search).get("next");
          const target = pending.redirectCheckout
            ? "/checkout"
            : getSafeInternalRedirect(nextParam, `/products/${pending.slug}`);
          router.replace(target);
          return;
        }
        const nextParam = new URLSearchParams(window.location.search).get("next");
        router.replace(getSafeInternalRedirect(nextParam, "/"));
      } else if (role && ["ADMIN", "SHOP_OWNER", "SUPER_ADMIN"].includes(role)) {
        try {
          window.localStorage.setItem("bc_existing_customer", "1");
        } catch {
          // Ignore storage errors
        }
        window.location.replace("/admin/dashboard");
      } else {
        setAuthError("Could not confirm your account. Please sign in again.");
      }
    } catch {
      setAuthError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setOrders([]);
    setRepairs([]);
    setIsAuthenticated(false);
  };

  const handleRequestCancel = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Customer requested cancellation from account" }),
      });
      if (res.ok) {
        await loadAccount();
      }
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className={`${styles.pending} mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8`}>
        <div className="h-72 animate-pulse rounded-3xl bg-[#F4F6FA]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className={styles.screen}>
        <div className={styles.brand}>
          <Image src="/bc-glass.webp" width={594} height={338} unoptimized alt=""
            className={styles.logo} />
          <div className={styles.wordmark}>Bujji <span>Cellulars</span></div>
          <p>Mobiles &amp; electronics · Dachepalli</p>
        </div>
        <div className={styles.panel}>
          <div className={styles.heading}>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">
              {authTab === "login" ? "Welcome back" : "Create account"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">Track orders and repairs.</p>
          </div>
          <div className="relative mt-4 grid grid-cols-2 border-b border-slate-200">
            {(["login","register"] as const).map(tab => (
              <button key={tab} type="button" aria-pressed={authTab === tab}
                disabled={submitting}
                onClick={() => {
                  setPhoneError("");
                  setAuthTab(tab);
                  setAuthError("");
                  setVisible(false);
                }}
                className="min-h-12 cursor-pointer font-semibold text-slate-600 aria-pressed:text-blue-700">
                {tab === "login" ? "Sign in" : "Register"}
              </button>
            ))}
            <span className={`absolute bottom-0 h-0.5 w-1/2 bg-blue-600 motion-safe:transition-transform ${authTab === "register" ? "translate-x-full" : ""}`} />
          </div>

          <GoogleButton disabled={submitting} onToken={authenticate} />
          <form onSubmit={e => { e.preventDefault(); void authenticate(); }} className="mt-4 space-y-3">
            {authTab === "register" && (
              <div className={styles.names}>
                <div>
                  <label htmlFor="customer-name" className="mb-1.5 block text-sm font-semibold text-[#111827]">
                    Full Name
                  </label>
                  <input
                    id="customer-name" autoComplete="name" type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="h-12 w-full rounded-lg border border-slate-300 px-3 text-base focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="customer-tel" className="mb-1.5 block text-sm font-semibold text-[#111827]">
                    Mobile Number
                  </label>
                  <input
                    id="customer-tel" autoComplete="tel" type="tel"
                    required
                    value={phone}
                    readOnly={submitting}
                    maxLength={32}
                    aria-invalid={!!phoneError}
                    aria-describedby={phoneError ? "customer-phone-error" : undefined}
                    onBlur={() => { if (phone && !registrationPhone(phone)) setPhoneError(phoneFormatError); }}
                    onChange={(e) => { setPhone(e.target.value); setPhoneError(""); }}
                    placeholder="10-digit mobile number"
                    className="h-12 w-full rounded-lg border border-slate-300 px-3 text-base focus:border-[#2563EB] focus:outline-none"
                  />
                  {phoneError && <p id="customer-phone-error" role="alert" className="mt-1 text-sm text-red-700">{phoneError}</p>}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="customer-email" className="mb-1.5 block text-sm font-semibold text-[#111827]">
                Email Address
              </label>
              <div className="relative"><Mail aria-hidden="true" size={18} className="pointer-events-none absolute left-3 top-4 text-slate-500"/>
              <input
                id="customer-email" autoComplete="email" type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-12 w-full rounded-lg border border-slate-300 pl-10 pr-12 text-base focus:border-[#2563EB] focus:outline-none"
              /></div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="customer-password" className="block text-sm font-semibold text-[#111827]">
                  Password
                </label>
                {authTab === "login" && (
                  <Link
                    href="/reset-password"
                    className="text-sm font-medium text-[#2563EB] hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative"><LockKeyhole aria-hidden="true" size={18} className="pointer-events-none absolute left-3 top-4 text-slate-500"/>
              <input
                id="customer-password" autoComplete={authTab === "login" ? "current-password" : "new-password"} type={visible ? "text" : "password"}
                required
                minLength={authTab === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-12 w-full rounded-lg border border-slate-300 pl-10 pr-12 text-base focus:border-[#2563EB] focus:outline-none"
              /><button type="button" aria-label={visible ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-600"
                  onClick={() => setVisible(v => !v)}>
                  {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
                </button></div>
            </div>

            {authError && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {authError}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={submitting}
              className="w-full"
            >
              {submitting && <LoaderCircle size={18} className="motion-safe:animate-spin" />}
              {submitting
                ? "Please wait..."
                : authTab === "login"
                ? "Sign In"
                : "Create Account"}
              {!submitting && <ArrowRight size={18} />}
            </Button>
          </form>

          <div className="mt-5 border-t border-[#E5E7EB] pt-4 text-center">
            <p className="text-xs text-[#64748B]">

              <Link
                href="/admin/login"
                className="font-semibold text-[#2563EB] hover:underline"
              >
                <ShieldCheck className="inline mr-1" size={16} /> Admin sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="blue">{user.role}</Badge>
            <span className="text-xs text-[#64748B]">{user.email}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[#111827] sm:text-3xl">
            Hello, {user.name}
          </h1>
          {user.phone && (
            <p className="mt-0.5 text-sm text-[#64748B]">{user.phone}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user.role !== "CUSTOMER" && (
            <ButtonLink href="/admin/dashboard" variant="primary" size="md">
              <ShieldCheck className="h-4 w-4" />
              Open Admin Dashboard
            </ButtonLink>
          )}
          <Button variant="outline" size="md" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>

      {user.role === "CUSTOMER" && <AddressBook key={user.id} name={user.name} phone={user.phone} />}

      {/* Tabs */}
      <div className="mt-8 flex gap-2 border-b border-[#E5E7EB] pb-3">
        {[
          { id: "orders", label: `Orders (${orders.length})`, icon: Package },
          { id: "repairs", label: `Repairs (${repairs.length})`, icon: Wrench },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#2563EB] text-white"
                  : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Orders Tab */}
      {activeTab === "orders" && (
        <div className="mt-6 space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-10 text-center">
              <p className="text-base font-semibold text-[#111827]">
                No orders placed yet
              </p>
              <ButtonLink href="/shop" className="mt-4">
                Start Shopping
              </ButtonLink>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <p className="text-xs font-mono text-[#64748B]">
                      Order #{order.orderNumber}
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#111827]">
                      {formatINR(order.totalAmount)}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {order.fulfillmentType === "STORE_PICKUP"
                        ? "Store Pickup"
                        : "Home Delivery"}{" "}
                      &bull; {new Date(order.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="blue">
                      Order: {order.status.replace(/_/g, " ")}
                    </Badge>
                    {order.payment && (
                      <Badge
                        variant={
                          order.payment.status === "VERIFIED"
                            ? "success"
                            : "neutral"
                        }
                      >
                        Payment: {order.payment.status.replace(/_/g, " ")}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="text-[#111827]">
                        {item.productName}{" "}
                        {item.variantLabel ? `(${item.variantLabel})` : ""} &times;{" "}
                        {item.quantity}
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {formatINR(item.totalPrice)}
                      </span>
                    </div>
                  ))}
                </div>

                {order.payment && (
                  <div className="mt-3 space-y-1.5 text-xs">
                    <p className="text-[#64748B]">
                      Payment Method:{" "}
                      <span className="font-semibold text-[#111827]">
                        {order.payment.method === "CASH_ON_DELIVERY"
                          ? "Cash on Delivery"
                          : "Direct UPI"}
                      </span>
                    </p>
                    {order.payment.upiReference && (
                      <p className="text-[#64748B]">
                        Submitted UPI Reference:{" "}
                        <span className="font-mono font-medium text-[#111827]">
                          {order.payment.upiReference}
                        </span>
                      </p>
                    )}
                    {order.payment.status === "UNDER_INVESTIGATION" && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                        Your payment is currently under bank verification. Please do not pay again while we check.
                      </div>
                    )}
                    {order.payment.status === "REJECTED" && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-700">
                        <strong>Payment Rejected:</strong>{" "}
                        {order.payment.rejectionReason ||
                          "Please upload a clearer screenshot or contact the store."}
                      </div>
                    )}
                    {order.payment.status === "REFUND_REQUIRED" && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                        Refund initiated manually by store ({order.payment.refundReason || "processing"}).
                      </div>
                    )}
                    {order.payment.status === "REFUNDED" && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800">
                        Manual refund of{" "}
                        <strong>
                          {formatINR(order.payment.refundAmount ?? order.totalAmount)}
                        </strong>{" "}
                        completed (Ref: {order.payment.refundReference}).
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                  {order.payment &&
                    order.payment.method === "UPI_QR" &&
                    order.status === "PENDING_PAYMENT" && proofExpired(order) && (
                      <p className="text-sm text-amber-800">Payment window closed. If you paid, contact the store with your order number. Do not pay again.</p>
                    )}
                  {order.payment?.method === "UPI_QR" && order.status === "PENDING_PAYMENT" && !proofExpired(order) &&
                    (order.payment.status === "AWAITING_PAYMENT" ||
                      order.payment.status === "REJECTED") && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setProofOrderId(order.id);
                          setProofScreenshotUrl("");
                          setProofUtr("");
                          setProofError("");
                        }}
                      >
                        {order.payment.status === "REJECTED"
                          ? "Resubmit Payment Proof"
                          : "Upload Payment Screenshot"}
                      </Button>
                    )}

                  {![
                    "SHIPPED",
                    "DELIVERED",
                    "CANCELLED",
                    "CANCELLATION_REQUESTED",
                  ].includes(order.status) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={cancellingId === order.id}
                      onClick={() => handleRequestCancel(order.id)}
                    >
                      <XCircle className="h-4 w-4 text-red-500" />
                      {cancellingId === order.id
                        ? "Requesting..."
                        : "Request Cancellation"}
                    </Button>
                  )}
                </div>

                {proofOrderId === order.id && !proofExpired(order) && (
                  <form
                    onSubmit={handleSubmitOrderProof}
                    className="mt-4 space-y-3 rounded-2xl border border-[#2563EB]/25 bg-[#F4F6FA] p-4"
                  >
                    <p className="text-xs font-semibold text-[#111827]">
                      Upload Payment Screenshot (Required, Max 5 MB)
                    </p>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadProofFile}
                      disabled={proofUploading}
                      className="block w-full text-xs text-[#64748B] file:mr-3 file:rounded-lg file:border-0 file:bg-[#2563EB] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                    />
                    {proofScreenshotUrl && (
                      <p className="text-xs font-medium text-emerald-700">
                        Screenshot uploaded cleanly.
                      </p>
                    )}
                    <input
                      type="text"
                      value={proofUtr}
                      onChange={(e) => setProofUtr(e.target.value)}
                      placeholder="UTR / Transaction Reference (Optional)"
                      className="h-9 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                    {proofError && (
                      <p className="text-xs font-medium text-red-600">{proofError}</p>
                    )}
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!proofScreenshotUrl || proofUploading || proofSubmitting}
                      >
                        {proofSubmitting ? "Submitting..." : "Submit Payment Proof"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setProofOrderId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Repairs Tab */}
      {activeTab === "repairs" && (
        <div className="mt-6 space-y-4">
          {repairs.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-10 text-center">
              <p className="text-base font-semibold text-[#111827]">
                No repair bookings found
              </p>
              <ButtonLink href="/repairs" className="mt-4">
                Book a Repair
              </ButtonLink>
            </div>
          ) : (
            repairs.map((repair) => (
              <div
                key={repair.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#2563EB]">
                      {repair.referenceNumber}
                    </p>
                    <h3 className="text-lg font-bold text-[#111827]">
                      {repair.mobileBrand} {repair.deviceModel}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      {repair.repairCategory.replace(/_/g, " ")} &bull; Preferred{" "}
                      {repair.preferredDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="blue">
                      {repair.status.replace(/_/g, " ")}
                    </Badge>
                    <Link
                      href={`/repairs?ref=${repair.referenceNumber}#track`}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View Timeline
                    </Link>
                  </div>
                </div>
                {repair.estimatedCost !== null && repair.estimatedCost !== undefined && (
                  <p className="mt-3 text-sm font-medium text-[#111827]">
                    Estimated Cost: {formatINR(repair.estimatedCost)}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
