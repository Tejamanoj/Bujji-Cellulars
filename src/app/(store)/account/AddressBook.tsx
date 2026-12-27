"use client";
import LocationPicker from "@/components/customer/LocationPicker";

import { contactErrors, phoneDigits, useFieldChecks, addressErrors } from "@/components/fieldChecks";

import { useEffect, useRef, useState } from "react";

type Place = { city: string; state: string };
type Entry = Place & {
  id?: string; label: string; fullName: string; phone: string; postalCode: string;
  addressLine1: string; addressLine2: string | null; isDefault?: boolean;
};
const input = "mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-base";
const primary = "rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50";
const link = "py-3 font-semibold text-blue-700 disabled:opacity-50";

export default function AddressBook({ name, phone }: { name: string; phone?: string | null }) {
  const details = useRef<HTMLDetailsElement>(null);
  const [rows, setRows] = useState<Entry[]>();
  const [draft, edit] = useState<Entry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [hint, setHint] = useState("");
  const fields = useFieldChecks(draft ? { ...contactErrors(draft.fullName, draft.phone), ...addressErrors(draft) } : {});
  const pin = draft?.postalCode;

  useEffect(() => {
    if (!pin || !/^[1-9]\d{5}$/.test(pin)) return;
    const controller = new AbortController();
    const fallback = "Enter your town and state manually.";
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/account/pin?pin=" + pin, { signal: controller.signal });
        const options: Place[] = res.ok ? await res.json() : [];
        if (controller.signal.aborted) return;
        setPlaces(options);
        setHint(options.length ? "Check the suggested details and edit if needed." : fallback);
        const first = options[0];
        if (first) edit(old => old?.postalCode === pin ? {
          ...old, city: old.city || (options.length === 1 ? first.city : ""),
          state: old.state || (options.every(p => p.state === first.state) ? first.state : ""),
        } : old);
      } catch {
        if (!controller.signal.aborted) setHint(fallback);
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [pin]);

  async function request(body?: object) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/account/addresses", body ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      } : { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Could not update addresses.");
      else { setRows(data.addresses); if (body) edit(undefined); }
    } catch {
      setError("Could not confirm changes. Refresh before retrying.");
    } finally { setBusy(false); }
  }

  function start(value?: Entry) {
    fields.reset(); setError(""); setPlaces([]); setHint(""); edit(value);
  }
  function field(key: Exclude<keyof Entry, "id" | "isDefault">, title: string) {
    return <label>{title}
      <input {...fields.props(key)} className={input + " aria-invalid:border-red-600"} required={key !== "addressLine2"} value={draft?.[key] ?? ""}
        inputMode={key === "postalCode" ? "numeric" : key === "phone" ? "tel" : "text"}
        maxLength={key === "postalCode" ? 6 : key.startsWith("address") ? 200 : 100}
        pattern={key === "postalCode" ? "[1-9][0-9]{5}" : undefined}
        onChange={e => {
          if (!draft) return;
          const value = e.target.value;
          if (key === "postalCode") {
            setPlaces([]); setHint("");
            edit({ ...draft, postalCode: value.replace(/\D/g, ""), city: "", state: "" });
          } else edit({ ...draft, [key]: value });
        }} />
      {fields.note(key)}
    </label>;
  }
  return <>
    {!draft && !busy && <div className="mt-5">
      <LocationPicker apply={({ city, state, postalCode, locality }) => {
        start({
          label: "Home", fullName: name, phone: phone ?? "", postalCode, city, state,
          addressLine1: "", addressLine2: locality,
        });
        if (details.current) details.current.open = true;
      }} />
    </div>}
    <details ref={details} className="mt-5 rounded-2xl border border-gray-200 bg-white p-4 text-sm"
    onToggle={e => { if (e.currentTarget.open && !rows && !busy) void request(); }}>
    <summary className="cursor-pointer py-2 text-base font-semibold">My addresses</summary>
    {busy && <p role="status">Please wait…</p>}
    {draft ? <form noValidate onSubmit={e => {
      e.preventDefault();
      if (!busy && fields.validate()) void request({ action: "save", id: draft.id, address: { ...draft, phone: phoneDigits(draft.phone) } });
    }}>
      <fieldset disabled={busy} className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2">
        <LocationPicker key={draft.id || "new"} apply={({ city, state, postalCode, locality }) => {
          setPlaces([]); setHint("");
          edit({ ...draft, city, state, postalCode, addressLine2: draft.addressLine2 || locality });
        }} />
        <label>Label<select className={input} value={draft.label}
          onChange={e => edit({ ...draft, label: e.target.value })}>
          <option>Home</option><option>Work</option><option>Other</option>
        </select></label>
        {field("fullName", "Full name")}{field("phone", "Mobile number")}
        {field("postalCode", "PIN code")}
        {hint && <p role="status" className="sm:col-span-2">{hint}</p>}
        {places.length > 1 && <label className="sm:col-span-2">Choose a post office (optional)
          <select className={input} value="" onChange={e => {
            if (e.target.value) edit({ ...draft, ...places[Number(e.target.value)] });
          }}>
            <option value="">Select location</option>
            {places.map((p, i) => <option key={i} value={i}>{p.city}, {p.state}</option>)}
          </select></label>}
        {field("city", "Village, town or city")}{field("state", "State or union territory")}
        {field("addressLine1", "House number and street")}{field("addressLine2", "Area or landmark (optional)")}
        <button className={primary}>Save address</button>
        <button type="button" className={link} onClick={() => start()}>Cancel</button>
      </fieldset>
    </form> : rows ? <>
      {rows.map(row => <div key={row.id} className="break-words border-t border-gray-100 pt-3">
        <strong>{row.label}{row.isDefault && " · Default"}</strong>
        <p>{row.fullName} · {row.phone}</p>
        <p>{[row.addressLine1, row.addressLine2, row.city, row.state, row.postalCode].filter(Boolean).join(", ")}</p>
        <div className="flex flex-wrap gap-x-5">
          <button disabled={busy} className={link} onClick={() => start(row)}>Edit</button>
          {!row.isDefault && <button disabled={busy} className={link}
            onClick={() => request({ action: "default", id: row.id })}>Make default</button>}
          <button disabled={busy} className="py-3 text-red-700" onClick={() => {
            if (confirm("Delete this saved address? Existing orders stay unchanged.")) void request({ action: "delete", id: row.id });
          }}>Delete</button>
        </div>
      </div>)}
      <button disabled={busy} className={primary} onClick={() => start({
        label: "Home", fullName: name, phone: phone ?? "", postalCode: "", city: "", state: "",
        addressLine1: "", addressLine2: "",
      })}>+ Add address</button>
    </> : !busy && <button className={link} onClick={() => request()}>Load addresses</button>}
    {error && <p className="mt-2 text-red-700" role="alert">{error}</p>}
  </details>
  </>;
}
