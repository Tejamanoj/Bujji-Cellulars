import { catalogFilter, demoOrder, demoRepair } from "@/lib/data/demo-records";
import { prisma } from "@/lib/db";

export type ReportPreset = "today" | "week" | "month" | "year" | "custom";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns the UTC start/end timestamps corresponding to a YYYY-MM-DD date in IST (UTC+05:30).
 */
export function getIstDayBoundsUtc(dateStr: string): { start: Date; end: Date } {
  const [y, m, d] = dateStr.split("-").map(Number);
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS;
  return { start: new Date(startUtcMs), end: new Date(endUtcMs) };
}

export function formatIstDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatIstMonthKey(date: Date): string {
  return formatIstDateKey(date).slice(0, 7);
}

export function resolveIstDateRange(
  preset: ReportPreset,
  customFrom?: string | null,
  customTo?: string | null
): { fromDate: string; toDate: string; start: Date; end: Date } {
  const nowIst = formatIstDateKey(new Date());
  const [year, month, day] = nowIst.split("-").map(Number);

  if (preset === "custom" && customFrom && customTo && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) && /^\d{4}-\d{2}-\d{2}$/.test(customTo)) {
    const start = getIstDayBoundsUtc(customFrom).start;
    const end = getIstDayBoundsUtc(customTo).end;
    return { fromDate: customFrom, toDate: customTo, start, end };
  }

  if (preset === "today") {
    const bounds = getIstDayBoundsUtc(nowIst);
    return { fromDate: nowIst, toDate: nowIst, ...bounds };
  }

  if (preset === "week") {
    const d = new Date(Date.UTC(year, month - 1, day - 6));
    const fromDate = d.toISOString().slice(0, 10);
    return {
      fromDate,
      toDate: nowIst,
      start: getIstDayBoundsUtc(fromDate).start,
      end: getIstDayBoundsUtc(nowIst).end,
    };
  }

  if (preset === "year") {
    const fromDate = `${year}-01-01`;
    return {
      fromDate,
      toDate: nowIst,
      start: getIstDayBoundsUtc(fromDate).start,
      end: getIstDayBoundsUtc(nowIst).end,
    };
  }

  // Default: current IST month
  const fromDate = `${year}-${String(month).padStart(2, "0")}-01`;
  return {
    fromDate,
    toDate: nowIst,
    start: getIstDayBoundsUtc(fromDate).start,
    end: getIstDayBoundsUtc(nowIst).end,
  };
}

export interface BusinessReportData {
  range: { preset: ReportPreset; fromDate: string; toDate: string };
  kpis: {
    todaySales: number;
    weeklySales: number;
    monthlyRevenue: number;
    yearlyRevenue: number;
    rangeNetRevenue: number;
    upiCollections: number;
    codCollections: number; shopCollections: number;
    refundAmount: number;
    repairRevenueCollected: number;
    totalOrders: number;
    cancelledOrders: number;
    completedRepairs: number;
    pendingRepairs: number;
    lowStockCount: number;
  };
  dailySeries: Array<{
    date: string;
    upiSales: number;
    codSales: number; shopSales: number;
    refunds: number;
    repairRevenue: number;
    netRevenue: number;
    orders: number;
  }>;
  monthlySeries: Array<{
    month: string;
    upiSales: number;
    codSales: number; shopSales: number;
    refunds: number;
    repairRevenue: number;
    netRevenue: number;
    orders: number;
  }>;
  bestSellingProducts: Array<{
    productName: string;
    quantitySold: number;
    revenue: number;
  }>;
  lowStockProducts: Array<{
    id: string;
    name: string;
    stockQuantity: number;
    lowStockThreshold: number;
  }>;
}

export async function generateBusinessReport(
  preset: ReportPreset,
  customFrom?: string | null,
  customTo?: string | null
): Promise<BusinessReportData> {
  const range = resolveIstDateRange(preset, customFrom, customTo);
  const nowIst = formatIstDateKey(new Date());
  const yearStart = resolveIstDateRange("year").start;
  const monthStart = resolveIstDateRange("month").start;
  const weekStart = resolveIstDateRange("week").start;
  const todayBounds = getIstDayBoundsUtc(nowIst);

  const earliestStart = new Date(
    Math.min(range.start.getTime(), yearStart.getTime(), weekStart.getTime())
  );
  const latestEnd = new Date(
    Math.max(range.end.getTime(), todayBounds.end.getTime())
  );

  const window = { gte: earliestStart, lte: latestEnd };
  const [orders, repairs, sales, payments, lowStockInventories] = await Promise.all([
    prisma.order.findMany({
      where: { NOT: demoOrder, OR: [{ createdAt: window }, { payment: { verifiedAt: window } }, { payment: { refundedAt: window } }] },
      select: {
        id: true,
        status: true,
        totalAmount: true,
        createdAt: true,
        items: {
          select: { productName: true, quantity: true, totalPrice: true },
        },
        payment: {
          select: {
            method: true,
            status: true,
            amount: true,
            verifiedAt: true,
            refundedAt: true, refundAmount: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.repairBooking.findMany({
      where: { NOT: demoRepair, updatedAt: { gte: earliestStart, lte: latestEnd } },
      select: {
        id: true,
        status: true,
        finalCost: true,
        estimatedCost: true,
        updatedAt: true,
      },
    }),
    prisma.quickSale.findMany({
      where: { createdAt: window },
      select: { amountPaid: true, createdAt: true, items: {
        select: { productName: true, quantity: true, totalPrice: true },
      } },
    }),
    prisma.repairPayment.findMany({
      where: { createdAt: window },
      select: { amount: true, kind: true, createdAt: true },
    }),
    prisma.inventory.findMany({
      where: { product: catalogFilter },
      select: {
        stockQuantity: true,
        lowStockThreshold: true,
        product: { select: { id: true, name: true, isActive: true } },
      },
    }),
  ]);

  let todaySales = 0;
  let weeklySales = 0;
  let monthlyRevenue = 0;
  let yearlyRevenue = 0;
  let upiCollections = 0;
  let codCollections = 0;
  let shopCollections = 0;
  let refundAmount = 0;
  let totalOrders = 0;
  let cancelledOrders = 0;
  let repairRevenueCollected = 0;
  let completedRepairs = 0;
  let pendingRepairs = 0;

  const dailyMap = new Map<
    string,
    {
      date: string;
      upiSales: number;
      codSales: number; shopSales: number;
      refunds: number;
      repairRevenue: number;
      netRevenue: number;
      orders: number;
    }
  >();
  const monthlyMap = new Map<
    string,
    {
      month: string;
      upiSales: number;
      codSales: number; shopSales: number;
      refunds: number;
      repairRevenue: number;
      netRevenue: number;
      orders: number;
    }
  >();
  const productSalesMap = new Map<
    string,
    { productName: string; quantitySold: number; revenue: number }
  >();

  const ensureDaily = (date: string) => {
    let row = dailyMap.get(date);
    if (!row) {
      row = {
        date,
        upiSales: 0,
        codSales: 0, shopSales: 0,
        refunds: 0,
        repairRevenue: 0,
        netRevenue: 0,
        orders: 0,
      };
      dailyMap.set(date, row);
    }
    return row;
  };

  const ensureMonthly = (month: string) => {
    let row = monthlyMap.get(month);
    if (!row) {
      row = {
        month,
        upiSales: 0,
        codSales: 0, shopSales: 0,
        refunds: 0,
        repairRevenue: 0,
        netRevenue: 0,
        orders: 0,
      };
      monthlyMap.set(month, row);
    }
    return row;
  };

  const inRange = (at: Date) => at >= range.start && at <= range.end;
  const buckets = (at: Date) => [
    ensureDaily(formatIstDateKey(at)), ensureMonthly(formatIstMonthKey(at)),
  ];
  function record(at: Date, channel: "upiSales" | "codSales" | "shopSales" | "refunds",
    amount: number, items: (typeof orders)[number]["items"] = []) {
    const t = at.getTime();
    const netContribution = channel === "refunds" ? -amount : amount;
    if (t >= yearStart.getTime() && t <= todayBounds.end.getTime()) {
      yearlyRevenue += netContribution;
    }
    if (t >= monthStart.getTime() && t <= todayBounds.end.getTime()) {
      monthlyRevenue += netContribution;
    }
    if (t >= weekStart.getTime() && t <= todayBounds.end.getTime()) {
      weeklySales += netContribution;
    }
    if (t >= todayBounds.start.getTime() && t <= todayBounds.end.getTime()) {
      todaySales += netContribution;
    }

    if (!inRange(at)) return;
    if (channel === "upiSales") upiCollections += amount;
    if (channel === "codSales") codCollections += amount;
    if (channel === "shopSales") shopCollections += amount;
    if (channel === "refunds") refundAmount += amount;
    for (const row of buckets(at)) {
      row[channel] += amount;
      row.netRevenue += netContribution;
    }
    for (const item of items) {
      const entry = productSalesMap.get(item.productName) ??
        { productName: item.productName, quantitySold: 0, revenue: 0 };
      entry.quantitySold += item.quantity;
      entry.revenue += Number(item.totalPrice);
      productSalesMap.set(item.productName, entry);
    }
  }

  for (const order of orders) {
    if (inRange(order.createdAt)) {
      totalOrders++;
      if (order.status === "CANCELLED") cancelledOrders++;
      for (const row of buckets(order.createdAt)) row.orders++;
    }
    const p = order.payment;
    if (!p) continue;
    if (p.status === "VERIFIED" || p.status === "CASH_COLLECTED" ||
        (p.verifiedAt && (p.status === "REFUND_REQUIRED" || p.status === "REFUNDED"))) {
      record(p.verifiedAt ?? order.createdAt, p.method === "UPI_QR" ? "upiSales" : "codSales",
        Number(p.amount), order.items);
    }
    if (p.status === "REFUNDED" && p.refundedAt) {
      record(p.refundedAt, "refunds", Number(p.refundAmount ?? p.amount));
    }
  }
  for (const sale of sales) record(sale.createdAt, "shopSales", Number(sale.amountPaid), sale.items);
  for (const payment of payments) {
    if (!inRange(payment.createdAt)) continue;
    const net = Number(payment.amount) * (payment.kind === "REFUND" ? -1 : 1);
    repairRevenueCollected += net;
    for (const row of buckets(payment.createdAt)) row.repairRevenue += net;
  }

  for (const rep of repairs) {
    const t = rep.updatedAt.getTime();
    const inRange = t >= range.start.getTime() && t <= range.end.getTime();
    if (!inRange) continue;

    if (rep.status === "COMPLETED") {
      completedRepairs += 1;
    } else if (rep.status !== "CANCELLED") {
      pendingRepairs += 1;
    }
  }

  const lowStockProducts = lowStockInventories
    .filter((i) => i.product.isActive && i.stockQuantity <= i.lowStockThreshold)
    .map((i) => ({
      id: i.product.id,
      name: i.product.name,
      stockQuantity: i.stockQuantity,
      lowStockThreshold: i.lowStockThreshold,
    }))
    .sort((a, b) => a.stockQuantity - b.stockQuantity);

  return {
    range: { preset, fromDate: range.fromDate, toDate: range.toDate },
    kpis: {
      todaySales: Number(todaySales.toFixed(2)),
      weeklySales: Number(weeklySales.toFixed(2)),
      monthlyRevenue: Number(monthlyRevenue.toFixed(2)),
      yearlyRevenue: Number(yearlyRevenue.toFixed(2)),
      rangeNetRevenue: Number((upiCollections + codCollections + shopCollections - refundAmount).toFixed(2)),
      upiCollections: Number(upiCollections.toFixed(2)),
      shopCollections: Number(shopCollections.toFixed(2)),
      codCollections: Number(codCollections.toFixed(2)),
      refundAmount: Number(refundAmount.toFixed(2)),
      repairRevenueCollected: Number(repairRevenueCollected.toFixed(2)),
      totalOrders,
      cancelledOrders,
      completedRepairs,
      pendingRepairs,
      lowStockCount: lowStockProducts.length,
    },
    dailySeries: Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    monthlySeries: Array.from(monthlyMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    ),
    bestSellingProducts: Array.from(productSalesMap.values())
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .slice(0, 10),
    lowStockProducts,
  };
}
