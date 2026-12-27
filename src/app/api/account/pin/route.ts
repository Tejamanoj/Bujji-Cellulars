import { getSessionUser } from "@/lib/auth";
import { z } from "zod";

const place = z.string().trim().min(1).max(100);
const result = z.array(z.object({
  PostOffice: z.array(z.object({ Name: place, State: place, Pincode: z.coerce.string() })),
}));

export async function GET(req: Request) {
  const pin = new URL(req.url).searchParams.get("pin");
  if (!pin || !/^[1-9]\d{5}$/.test(pin)) return Response.json([], { status: 400 });
  if ((await getSessionUser())?.role !== "CUSTOMER") return Response.json([], { status: 401 });
  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: AbortSignal.timeout(3500), redirect: "error", next: { revalidate: 86400 },
    });
    if (!response.ok) return Response.json([]);
    const offices = result.parse(await response.json())[0]?.PostOffice ?? [];
    return Response.json(offices.filter(p => p.Pincode === pin).map(p => ({
      city: p.Name, state: p.State,
    })));
  } catch {
    return Response.json([]);
  }
}
