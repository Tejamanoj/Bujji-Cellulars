import { catalogFilter, demoCustomer, demoOrder, demoRepair } from "@/lib/data/demo-records";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import {
  formatIstDateKey,
  getIstDayBoundsUtc,
} from "@/lib/reports/business-reports";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  try {
    await requireStaff();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const todayIst = formatIstDateKey(new Date());
    const { start, end } = getIstDayBoundsUtc(todayIst);

    const [orders, quickSales, repairPayments, pendingPaymentsCount, lowStockProducts, pendingOrders, pendingRepairs, totalCustomers] =
      await Promise.all([
        prisma.order.findMany({
          where: { NOT: demoOrder, OR: [
            { createdAt: { gte: start, lte: end } },
            { payment: { verifiedAt: { gte: start, lte: end } } },
            { payment: { refundedAt: { gte: start, lte: end } } },
          ] },
          select: {
            totalAmount: true,
            createdAt: true,
            payment: { select: { verifiedAt: true, refundedAt: true, refundAmount: true, method: true, status: true, amount: true } },
            items: {
              select: {
                quantity: true,
                totalPrice: true,
                product: { select: { purchasePrice: true } },
              },
            },
          },
        }),
        prisma.quickSale
          .findMany({
            where: { createdAt: { gte: start, lte: end } },
            select: {
              amountPaid: true,
              paymentMethod: true,
              items: {
                select: {
                  quantity: true,
                  totalPrice: true,
                  purchasePriceSnapshot: true,
                },
              },
            },
          }),
        prisma.repairPayment
          .findMany({
            where: { createdAt: { gte: start, lte: end } },
            select: { amount: true, method: true, kind: true },
          }),
        prisma.payment.count({
          where: { order: { NOT: demoOrder }, status: "PENDING_VERIFICATION" },
        }),
        prisma.inventory.count({
          where: { stockQuantity: { lte: prisma.inventory.fields.lowStockThreshold },
            product: { isActive: true, ...catalogFilter } },
        }),
        prisma.order.count({ where: { NOT: demoOrder, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "PACKED"] } } }),
        prisma.repairBooking.count({ where: { NOT: demoRepair, status: { notIn: ["COMPLETED", "CANCELLED"] } } }),
        prisma.user.count({ where: { NOT: demoCustomer, role: { name: "CUSTOMER" } } }),
      ]);

    let onlineSales = 0;
    let shopSales = 0;
    let repairCollections = 0;
    let cashReceived = 0;
    let upiReceived = 0;
    let cardReceived = 0;
    let refunds = 0;
    let estimatedGrossProfit = 0;
    let hasProfitCostData = false;

    for (const o of orders) {
      const amt = Number(o.payment?.amount?.toString() ?? o.totalAmount.toString());
      const p = o.payment;
      if (!p) continue;
      if (p.status === "REFUNDED" && p.refundedAt && p.refundedAt >= start && p.refundedAt <= end) {
        refunds += Number(p.refundAmount ?? p.amount);
      }
      const at = p.verifiedAt ?? o.createdAt;
      if (at < start || at > end) continue;
      if (p.status === "VERIFIED" || p.status === "CASH_COLLECTED" ||
          (p.verifiedAt && (p.status === "REFUNDED" || p.status === "REFUND_REQUIRED"))) {
        onlineSales += amt;
        if (p.method === "UPI_QR") upiReceived += amt;
        else cashReceived += amt;
        for (const it of o.items) {
          const buy = it.product?.purchasePrice
            ? Number(it.product.purchasePrice.toString())
            : null;
          if (buy !== null) {
            hasProfitCostData = true;
            estimatedGrossProfit += Number(it.totalPrice.toString()) - buy * it.quantity;
          }
        }
      }
    }

    for (const s of quickSales) {
      const amt = Number(s.amountPaid.toString());
      shopSales += amt;
      if (s.paymentMethod === "CASH") cashReceived += amt;
      else if (s.paymentMethod === "UPI") upiReceived += amt;
      else if (s.paymentMethod === "CARD_AT_STORE") cardReceived += amt;

      for (const it of s.items) {
        const buy = it.purchasePriceSnapshot
          ? Number(it.purchasePriceSnapshot.toString())
          : null;
        if (buy !== null) {
          hasProfitCostData = true;
          estimatedGrossProfit += Number(it.totalPrice.toString()) - buy * it.quantity;
        }
      }
    }

    for (const rp of repairPayments) {
      const amt = Number(rp.amount.toString());
      if (rp.kind === "REFUND") {
        refunds += amt;
      } else {
        repairCollections += amt;
        if (rp.method === "CASH") cashReceived += amt;
        else if (rp.method === "UPI") upiReceived += amt;
        else if (rp.method === "CARD_AT_STORE") cardReceived += amt;
      }
    }

    const totalCollections = cashReceived + upiReceived + cardReceived - refunds;

    return NextResponse.json(
      {
        dateIst: todayIst,
        lowStockProducts, pendingOrders, pendingRepairs, totalCustomers,
        onlineSales: Number(onlineSales.toFixed(2)),
        shopSales: Number(shopSales.toFixed(2)),
        repairCollections: Number(repairCollections.toFixed(2)),
        cashReceived: Number(cashReceived.toFixed(2)),
        upiReceived: Number(upiReceived.toFixed(2)),
        cardReceived: Number(cardReceived.toFixed(2)),
        refunds: Number(refunds.toFixed(2)),
        pendingPaymentsCount,
        totalCollections: Number(totalCollections.toFixed(2)),
        estimatedGrossProfit: hasProfitCostData
          ? Number(estimatedGrossProfit.toFixed(2))
          : null,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
