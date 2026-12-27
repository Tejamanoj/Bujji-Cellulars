"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";

type Place = { city: string; state: string; postalCode: string; locality: string };
export default function LocationPicker({ apply }: { apply: (place: Place) => void }) {
  const [place, setPlace] = useState<Place>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function locate() {
    setPlace(undefined);
    setBusy(true);
    setMessage("");
    let located = false;
    try {
      if (!window.isSecureContext || !navigator.geolocation) {
        setMessage("Open the secure site in a browser that supports location, or type your address.");
        return;
      }
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000, maximumAge: 0 }));
      located = true;
      const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
      url.searchParams.set("latitude", String(coords.latitude));
      url.searchParams.set("longitude", String(coords.longitude));
      url.searchParams.set("localityLanguage", "en");
      const res = await fetch(url, {
        credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
        redirect: "error", signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const text = (v: unknown) => typeof v === "string" ? v.trim().slice(0, 100) : "";
      const city = text(data.city) || text(data.locality);
      const state = text(data.principalSubdivision);
      if (data.countryCode !== "IN" || !city || !state) throw new Error();
      const locality = text(data.locality);
      setPlace({ city, state, locality: locality === city ? "" : locality,
        postalCode: /^[1-9]\d{5}$/.test(text(data.postcode)) ? text(data.postcode) : "" });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      if (located) setMessage("We found your location but couldn't match it to an address in India. Enter your address manually.");
      else if (code === 1) setMessage("Location is blocked. Allow location in your browser’s site settings and turn on device location services, or type your address.");
      else if (code === 3) setMessage("Finding your location timed out. Try again or type your address.");
      else setMessage("Location unavailable. Check device location services or type your address.");
    } finally { setBusy(false); }
  }
  return <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-sm sm:col-span-2">
    <button type="button" onClick={locate} disabled={busy} className="flex items-center gap-2 py-1 font-semibold text-blue-700">
      <MapPin size={16} />{busy ? "Finding your area…" : "Use my current location"}
    </button>
    <p className="mt-1 text-xs text-slate-600">Optional. This sends your current coordinates once to BigDataCloud to suggest your area. You can type your address instead.</p>
    {message && <p role="status" className="mt-2">{message}</p>}
    {place && <div className="mt-2" role="status">
      <strong>{[place.locality, place.city, place.state, place.postalCode].filter(Boolean).join(", ")}</strong>
      <p className="text-xs">Check this area before replacing the town, state and PIN. Enter your street and any missing PIN manually.</p>
      <button type="button" onClick={() => { apply(place); setPlace(undefined); setMessage("Check all address fields before continuing."); }}
        className="mr-4 py-2 font-semibold text-blue-700">Use this area</button>
      <button type="button" onClick={() => setPlace(undefined)}>Dismiss</button>
    </div>}
  </div>;
}
