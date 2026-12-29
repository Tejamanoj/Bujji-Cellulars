"use client";

import { useCart } from "@/components/cart/CartProvider";
import { Bell, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

type Feed = {
  alerts: { id: string; title: string; reference: string; createdAt: string; readAt: string | null }[];
  unread: number;
  enabled: boolean;
  publicKey?: string;
};

const scope = "/customer-alerts/";
const endpoint = "/api/account/alerts";
async function post(data: object) {
  const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Unable to update alerts. Please try again.");
}

async function enable(key?: string) {
  if (!key) throw new Error("Push is unavailable. You can still read updates here.");
  if (!("Notification" in window && "serviceWorker" in navigator && "PushManager" in window)) {
    throw new Error("On iPhone, add this site to your Home Screen and open it there. Otherwise try a browser with Web Push.");
  }
  if (await Notification.requestPermission() !== "granted") {
    throw new Error("Alerts are off. You can allow them in browser settings.");
  }
  const reg = await navigator.serviceWorker.register("/customer-alerts.js", { scope });
  if (!reg.active) {
    const worker = reg.installing || reg.waiting;
    if (!worker) throw new Error("Please retry after the app loads.");
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Please retry enabling alerts.")), 10000);
      function check() {
        if (worker?.state !== "activated") return;
        clearTimeout(timer);
        worker.removeEventListener("statechange", check);
        resolve();
      }
      worker.addEventListener("statechange", check);
      check();
    });
  }
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: key,
  });
  await post({ action: "on", ...sub.toJSON() });
}

export default function CustomerAlerts() {
  const { showNotice } = useCart();
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Feed>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [welcome, setWelcome] = useState(false);
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    dialog.current?.close();
  }, [path]);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const version = ++latest.current;
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      const info = res.ok ? await res.json() as Feed : undefined;
      if (version !== latest.current) return;
      setData(info);
      if (info) setMessage("");
      else if (res.status !== 401) setMessage("Could not load updates. Try again later.");
    } catch {
      if (version === latest.current) { setData(undefined); setMessage("Could not load updates."); }
    }
  }, []);
  useEffect(() => {
    const sync = () => { if (!document.hidden) void load(); };
    const timer = setTimeout(sync, 0);
    document.addEventListener("visibilitychange", sync);
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("bc-customer") : null;
    if (channel) channel.onmessage = sync;
    return () => { clearTimeout(timer); channel?.close(); document.removeEventListener("visibilitychange", sync); };
  }, [load]);
  useEffect(() => {
    if (!data) return;
    let first = false;
    try {
      first = sessionStorage.getItem("bc_new_customer") === "1";
      sessionStorage.removeItem("bc_new_customer");
    } catch {}
    const fromPush = path === "/account" && new URLSearchParams(location.search).get("alerts") === "1";
    if (fromPush) {
      const url = new URL(location.href);
      url.searchParams.delete("alerts");
      history.replaceState(history.state, "", url);
    }
    if ((first && !data.enabled) || fromPush) {
      const showWelcome = first && !data.enabled;
      const open = () => {
        setWelcome(showWelcome);
        dialog.current?.showModal();
      };
      if (window.__bcSplashDone) queueMicrotask(open);
      else window.addEventListener("bujji:splash-done", open, { once: true });
    }
  }, [data, path]);

  async function act(action: "on" | "off" | "read") {
    if (busy || !data) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "on") {
        await enable(data.publicKey);
        dialog.current?.close();
        showNotice("Notifications enabled.");
      }
      if (action === "off") {
        await post({ action });
        const reg = await navigator.serviceWorker?.getRegistration(scope);
        if (reg?.scope === new URL(scope, location.href).href) {
          await (await reg.pushManager.getSubscription())?.unsubscribe();
        }
      }
      if (action === "read") await post({ action, ids: data.alerts.filter(a => !a.readAt).map(a => a.id) });
      await load();
      setWelcome(false);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Please try again.");
    } finally { setBusy(false); }
  }
  if (!data && !message) return null;
  return <>
    <button type="button" aria-label={`Notifications, ${data?.unread ?? 0} unread`}
      onClick={() => { setWelcome(false); dialog.current?.showModal(); void load(); }}
      className="relative grid h-9 w-9 place-items-center rounded-xl border border-gray-200">
      <Bell size={17} />
      {!!data?.unread && <span className="absolute -right-1 -top-1 rounded-full bg-blue-600 px-1.5 text-[10px] font-bold text-white">{data.unread > 99 ? "99+" : data.unread}</span>}
    </button>
    <dialog ref={dialog} aria-label="Customer notifications"
      onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
      className="fixed inset-0 m-auto max-h-[80dvh] w-[min(92vw,420px)] overflow-auto rounded-2xl border border-blue-100 bg-white p-0 text-left text-sm text-slate-900 shadow-xl backdrop:bg-slate-900/35">
      <div className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{welcome ? "Stay updated with Bujji Cellulars" : "Notifications"}</h2>
        <button type="button" aria-label="Close" className="p-2" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      {data && <>
        <p className="my-3 text-slate-600">Get order, payment and repair updates on this device. You can change this anytime.</p>
        <button type="button" disabled={busy} onClick={() => act(data.enabled ? "off" : "on")}
          className="w-full rounded-xl bg-[#092779] py-3 font-semibold text-white disabled:opacity-60">
          {busy ? "Please wait…" : data.enabled ? "Turn off device alerts" : "Enable notifications"}
        </button>
        {welcome && <button type="button" className="mt-1 w-full py-3" onClick={() => dialog.current?.close()}>Maybe later</button>}
      </>}
      {message && <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>}
      {data && !welcome && <>
        {data.unread > 0 && <button type="button" disabled={busy} className="py-3 text-blue-700" onClick={() => act("read")}>Mark displayed updates as read</button>}
        {!data.alerts.length && <p className="mt-5 text-slate-500">No updates yet.</p>}
        {data.alerts.map(a => (
          <button
            key={a.id}
            type="button"
            onClick={() => {
              if (!a.readAt) {
                void post({ action: "read", ids: [a.id] }).then(() => load());
              }
              dialog.current?.close();
              router.push(a.reference.startsWith("REP-") ? "/repairs#my-repairs" : "/account?alerts=1");
            }}
            className="block w-full border-t border-gray-100 py-3 text-left transition hover:bg-slate-50"
          >
            <p className={a.readAt ? "text-slate-600" : "font-bold text-blue-700"}>{a.title}</p>
            <p className="mt-1 text-xs text-slate-500">{a.reference} · {new Date(a.createdAt).toLocaleString("en-IN")}</p>
          </button>
        ))}
      </>}
      </div>
    </dialog>
  </>;
}
