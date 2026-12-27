import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCustomerAccountData } from "@/lib/data/store-service";

export async function GET(req: Request) {
  const session = await getSessionUser();
  if (new URL(req.url).searchParams.get("view") === "session") {
    const user = session ? await prisma.user.findFirst({
      where: { id: session.userId, isActive: true, sessionVersion: session.sessionVersion ?? 1 },
      select: { id: true },
    }) : null;
    return NextResponse.json({ user }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!session) {
    return NextResponse.json({ user: null, orders: [], repairs: [], customizations: [] });
  }
  const data = await getCustomerAccountData(session.userId);
  return NextResponse.json(data);
}
