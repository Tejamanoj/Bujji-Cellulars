import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCustomerAccountData } from "@/lib/data/store-service";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ user: null, orders: [], repairs: [], customizations: [] });
  }
  const data = await getCustomerAccountData(session.userId);
  return NextResponse.json(data);
}
