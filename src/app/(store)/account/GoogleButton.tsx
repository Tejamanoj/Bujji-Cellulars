"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type GoogleWindow = Window & { google?: { accounts: { id: {
  initialize(options: { client_id: string; nonce: string; callback: (r: { credential: string }) => void }): void;
  renderButton(node: HTMLElement, options: Record<string, string | number>): void;
} } } };

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();

export default function GoogleButton({ disabled, onToken }: {
  disabled: boolean; onToken: (token: string) => Promise<void>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const callback = useRef(onToken);
  useEffect(() => { callback.current = onToken; }, [onToken]);
  useEffect(() => {
    const node = host.current;
    if (!ready || !node || !clientId) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function prepare(target: HTMLDivElement, id: string) {
      const response = await fetch("/api/auth/google", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }), signal,
      });
      if (!response.ok) throw new Error();
      const { nonce } = await response.json();
      if (signal.aborted) return;
      const google = (window as GoogleWindow).google?.accounts.id;
      if (!google || !nonce) throw new Error();
      google.initialize({ client_id: id, nonce, callback: ({ credential }) => {
        if (!signal.aborted && credential) void callback.current(credential);
      } });
      google.renderButton(target, { theme: "outline", size: "large", text: "continue_with",
        width: Math.min(360, target.clientWidth) });
    }
    void prepare(node, clientId).catch(() => { if (!signal.aborted) setFailed(true); });
    return () => { controller.abort(); node.replaceChildren(); };
  }, [ready]);
  if (!clientId) return null;
  return <div className="mt-4 text-center text-sm text-slate-500">
    <Script src="https://accounts.google.com/gsi/client" onReady={() => setReady(true)}
      onError={() => setFailed(true)} />
    {failed ? <p role="status">Google sign-in unavailable. Continue with email.</p> :
      <div ref={host} inert={disabled} className="flex min-h-10 justify-center" />}
    {!failed && <p className="mt-3">or continue with email</p>}
  </div>;
}
