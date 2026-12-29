import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { getCustomerRepairs } from "@/lib/data/store-service";
import { merchantUpi, publicContact } from "@/lib/store-details";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: NO_STORE }
      );
    }

    const repairs = await getCustomerRepairs(session.userId);
    let shop = {
      storeName: "Bujji Cellulars",
      storePhone: "",
      storeAddress: "",
      merchantUpiId: "",
      merchantUpiName: "Bujji Cellulars",
      upiEnabled: true,
    };

    if (await isDatabaseAvailable()) {
      const settings = await prisma.storeSettings.findUnique({
        where: { id: "default" },
        select: {
          storeName: true,
          storePhone: true,
          storeAddress: true,
          storeEmail: true,
          upiId: true,
          upiDisplayName: true,
          upiEnabled: true,
        },
      });
      if (settings) {
        const contact = publicContact({
          storeAddress: settings.storeAddress,
          storePhone: settings.storePhone,
          storeEmail: settings.storeEmail,
        });
        shop = {
          storeName: settings.storeName || shop.storeName,
          storePhone: contact.storePhone,
          storeAddress: contact.storeAddress,
          merchantUpiId: merchantUpi(settings.upiId),
          merchantUpiName: settings.upiDisplayName || shop.merchantUpiName,
          upiEnabled: settings.upiEnabled,
        };
      }
    }

    return NextResponse.json(
      { repairs, shop },
      { status: 200, headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
