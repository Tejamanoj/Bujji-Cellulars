"use client";

import { useState } from "react";

export function ShopOwnerForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/staff", {
        method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, role: "SHOP_OWNER" }),
      });
      if (response.ok) {
        form.reset();
        setMessage("Shop owner account created. Sign in through Admin Login.");
      } else {
        setMessage((await response.json()).error || "Could not create account.");
      }
    } catch {
      setMessage("Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={create} className="my-6 grid max-w-xl gap-4 rounded-2xl bg-white p-5">
    <h2 className="text-lg font-bold">Add shop owner</h2>
    <p>Give someone their own login for products, sales, repairs and reports.</p>
    <label>Full name<input required name="name" minLength={2} maxLength={80} className="block w-full rounded-lg border p-3" /></label>
    <label>Email<input required name="email" type="email" autoComplete="off" className="block w-full rounded-lg border p-3" /></label>
    <label>New password (10 characters minimum)<input required name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} className="block w-full rounded-lg border p-3" /></label>
    <button disabled={busy} className="rounded-xl bg-blue-600 p-3 font-semibold text-white">{busy ? "Creating…" : "Create shop owner account"}</button>
    <p role="status">{message}</p>
  </form>;
}
