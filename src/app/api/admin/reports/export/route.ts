import { catalogFilter, demoOrder, demoRepair } from "@/lib/data/demo-records";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { verifyTotpToken } from "@/lib/security/totp";
import {
  formatIstDateKey,
  generateBusinessReport,
  resolveIstDateRange,
  type ReportPreset,
} from "@/lib/reports/business-reports";
import {
  buildSafeCsv,
  buildSafeXlsx,
  type ExportDatasetType,
} from "@/lib/reports/export-security";
import { handleApiError } from "@/lib/api-helpers";

const exportSchema = z.object({
  type: z.enum([
    "orders",
    "repairs",
    "inventory",
    "payments",
    "refunds",
    "daily_sales",
    "monthly_sales",
  ]),
  format: z.enum(["csv", "xlsx"]).default("xlsx"),
  preset: z.enum(["today", "week", "month", "year", "custom"]).default("month"),
  from: z.string().optional().nullable(),
  to: z.string().optional().nullable(),
  search: z.string().max(100).optional().nullable(),
  mfaCode: z.string().trim().min(6).max(12),
});

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const parsed = exportSchema.parse(await req.json());

    // Require fresh TOTP MFA verification for every sensitive business export
    const dbAdmin = await prisma.user.findUnique({
      where: { id: admin.userId },
      select: { mfaEnabled: true, mfaSecret: true },
    });
    if (!dbAdmin?.mfaEnabled || !dbAdmin.mfaSecret) {
      return NextResponse.json(
        { error: "Enable TOTP MFA in Admin Settings before exporting reports." },
        { status: 403 }
      );
    }
    if (!verifyTotpToken(dbAdmin.mfaSecret, parsed.mfaCode)) {
      return NextResponse.json(
        { error: "Invalid 6-digit authenticator code." },
        { status: 401 }
      );
    }

    const range = resolveIstDateRange(
      parsed.preset as ReportPreset,
      parsed.from,
      parsed.to
    );
    const search = (parsed.search || "").trim().toLowerCase();

    let headers: string[] = [];
    let keys: string[] = [];
    let rows: Array<Record<string, unknown>> = [];

    const type: ExportDatasetType = parsed.type;
    if (type === "orders") {
      const orders = await prisma.order.findMany({
        where: { NOT: demoOrder, createdAt: { gte: range.start, lte: range.end } },
        select: {
          orderNumber: true,
          customerName: true,
          fulfillmentType: true,
          status: true,
          totalAmount: true,
          createdAt: true,
          payment: { select: { method: true, status: true, upiReference: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 2000,
      });
      headers = ["Order #", "Date (IST)", "Customer", "Fulfillment", "Status", "Payment Method", "Payment Status", "UTR", "Total (INR)"];
      keys = ["orderNumber", "date", "customer", "fulfillment", "status", "method", "paymentStatus", "utr", "total"];
      rows = orders
        .filter((o) => !search || o.orderNumber.toLowerCase().includes(search) || o.customerName.toLowerCase().includes(search))
        .map((o) => ({
          orderNumber: o.orderNumber,
          date: formatIstDateKey(o.createdAt),
          customer: o.customerName,
          fulfillment: o.fulfillmentType,
          status: o.status,
          method: o.payment?.method ?? "",
          paymentStatus: o.payment?.status ?? "",
          utr: o.payment?.upiReference ?? "",
          total: Number(o.totalAmount.toString()),
        }));
    } else if (type === "repairs") {
      const repairs = await prisma.repairBooking.findMany({
        where: { NOT: demoRepair, createdAt: { gte: range.start, lte: range.end } },
        select: {
          referenceNumber: true,
          customerName: true,
          mobileBrand: true,
          deviceModel: true,
          repairCategory: true,
          status: true,
          estimatedCost: true,
          finalCost: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 2000,
      });
      headers = ["Ref #", "Date (IST)", "Customer", "Brand", "Model", "Category", "Status", "Estimated (INR)", "Final (INR)"];
      keys = ["ref", "date", "customer", "brand", "model", "category", "status", "estimated", "final"];
      rows = repairs
        .filter((r) => !search || r.referenceNumber.toLowerCase().includes(search) || r.customerName.toLowerCase().includes(search) || r.deviceModel.toLowerCase().includes(search))
        .map((r) => ({
          ref: r.referenceNumber,
          date: formatIstDateKey(r.createdAt),
          customer: r.customerName,
          brand: r.mobileBrand,
          model: r.deviceModel,
          category: r.repairCategory,
          status: r.status,
          estimated: r.estimatedCost ? Number(r.estimatedCost.toString()) : "",
          final: r.finalCost ? Number(r.finalCost.toString()) : "",
        }));
    } else if (type === "inventory") {
      const items = await prisma.product.findMany({
        where: { isActive: true, ...catalogFilter },
        select: {
          name: true,
          model: true,
          sellingPrice: true,
          availabilityStatus: true,
          category: { select: { name: true } },
          brand: { select: { name: true } },
          inventory: {
            select: { stockQuantity: true, reservedQuantity: true, lowStockThreshold: true },
          },
        },
        orderBy: { name: "asc" },
      });
      headers = ["Product", "Brand", "Category", "Model", "Price (INR)", "Stock", "Reserved", "Threshold", "Status"];
      keys = ["name", "brand", "category", "model", "price", "stock", "reserved", "threshold", "status"];
      rows = items
        .filter((p) => !search || p.name.toLowerCase().includes(search) || p.brand.name.toLowerCase().includes(search))
        .map((p) => ({
          name: p.name,
          brand: p.brand.name,
          category: p.category.name,
          model: p.model,
          price: Number(p.sellingPrice.toString()),
          stock: p.inventory?.stockQuantity ?? 0,
          reserved: p.inventory?.reservedQuantity ?? 0,
          threshold: p.inventory?.lowStockThreshold ?? 5,
          status: p.availabilityStatus,
        }));
    } else if (type === "payments" || type === "refunds") {
      const payments = await prisma.payment.findMany({
        where: {
          order: { NOT: demoOrder },
          createdAt: { gte: range.start, lte: range.end },
          ...(type === "refunds"
            ? { status: { in: ["REFUND_REQUIRED", "REFUNDED"] } }
            : {}),
        },
        select: {
          method: true,
          status: true,
          amount: true,
          upiReference: true,
          refundReference: true,
          refundReason: true,
          verifiedAt: true,
          createdAt: true,
          order: { select: { orderNumber: true, customerName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 2000,
      });
      headers = ["Order #", "Date (IST)", "Customer", "Method", "Status", "Amount (INR)", "UTR", "Refund Ref", "Refund Reason"];
      keys = ["orderNumber", "date", "customer", "method", "status", "amount", "utr", "refundRef", "refundReason"];
      rows = payments.map((p) => ({
        orderNumber: p.order.orderNumber,
        date: formatIstDateKey(p.createdAt),
        customer: p.order.customerName,
        method: p.method,
        status: p.status,
        amount: Number(p.amount.toString()),
        utr: p.upiReference ?? "",
        refundRef: p.refundReference ?? "",
        refundReason: p.refundReason ?? "",
      }));
    } else {
      const report = await generateBusinessReport(parsed.preset, parsed.from, parsed.to);
      const series = type === "daily_sales" ? report.dailySeries : report.monthlySeries;
      headers = [type === "daily_sales" ? "Date (IST)" : "Month", "Orders", "UPI Sales (INR)", "COD Sales (INR)", "Shop Sales (INR)", "Refunds (INR)", "Repair Revenue (INR)", "Net Sales (INR)"];
      keys = ["label", "orders", "upiSales", "codSales", "shopSales", "refunds", "repairRevenue", "netRevenue"];
      rows = series.map((s) => ({
        label: "date" in s ? s.date : s.month,
        orders: s.orders,
        upiSales: s.upiSales,
        codSales: s.codSales, shopSales: s.shopSales,
        refunds: s.refunds,
        repairRevenue: s.repairRevenue,
        netRevenue: s.netRevenue,
      }));
    }

    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "SENSITIVE_REPORT_EXPORTED",
        entityType: "Report",
        entityId: type,
        details: { format: parsed.format, rows: rows.length, range: `${range.fromDate}_${range.toDate}` },
      },
    });

    const filename = `bujji-${type}-${range.fromDate}-to-${range.toDate}.${parsed.format}`;
    if (parsed.format === "csv") {
      const csv = buildSafeCsv(headers, rows, keys);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store, max-age=0",
        },
      });
    }

    const xlsx = await buildSafeXlsx(type.replace(/_/g, " "), headers, rows, keys);
    return new NextResponse(new Uint8Array(xlsx), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
