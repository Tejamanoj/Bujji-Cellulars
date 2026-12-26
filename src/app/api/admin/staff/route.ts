import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireSuperAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  phone: z.string().trim().min(8).max(20).optional(),
  password: z.string().min(10).max(128),
  role: z.enum(["SHOP_OWNER", "SUPER_ADMIN"]).default("SHOP_OWNER"),
});

export async function GET() {
  try {
    await requireSuperAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const staff = await prisma.user.findMany({
      where: {
        role: { name: { in: ["ADMIN", "SHOP_OWNER", "SUPER_ADMIN"] } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        mfaEnabled: true,
        createdAt: true,
        role: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(
      {
        staff: staff.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          isActive: u.isActive,
          mfaEnabled: u.mfaEnabled,
          role: u.role.name,
          createdAt: u.createdAt.toISOString(),
        })),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireSuperAdmin();
    const parsed = createStaffSchema.parse(await req.json());
    const normalizedEmail = parsed.email.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409, headers: NO_STORE }
      );
    }

    const role = await prisma.role.upsert({
      where: { name: parsed.role },
      update: {},
      create: {
        name: parsed.role,
        description:
          parsed.role === "SHOP_OWNER"
            ? "Shop owner daily business operations"
            : "Super administrator full system access",
      },
    });

    const passwordHash = await hashPassword(parsed.password);
    const created = await prisma.user.create({
      data: {
        name: parsed.name,
        email: normalizedEmail,
        phone: parsed.phone || null,
        passwordHash,
        roleId: role.id,
        isActive: true,
      },
      select: { id: true, name: true, email: true, role: { select: { name: true } } },
    });

    await prisma.auditLog.create({
      data: {
        actorId: actor.userId,
        action: "STAFF_ACCOUNT_CREATED",
        entityType: "User",
        entityId: created.id,
        details: { role: parsed.role, email: created.email },
      },
    });

    return NextResponse.json(
      { user: { ...created, role: created.role.name } },
      { status: 201, headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
