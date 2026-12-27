import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session || session.role !== "CUSTOMER") {
      return Response.json({ contact: null }, { headers });
    }
    const contact = await prisma.user.findFirst({
      where: {
        id: session.userId,
        isActive: true,
        role: { name: "CUSTOMER" },
        sessionVersion: session.sessionVersion ?? 1,
      },
      select: { name: true, phone: true, email: true },
    });
    return Response.json({ contact }, { headers });
  } catch {
    return Response.json({ contact: null }, { headers, status: 503 });
  }
}
