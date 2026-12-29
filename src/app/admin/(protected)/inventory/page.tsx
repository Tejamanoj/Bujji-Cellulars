"use client";

import { useState } from "react";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { useAdminState } from "@/components/admin/useAdminState";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export default function AdminInventoryPage() {
  const [searchText, setSearchText] = useState("");
  const { data, loading, refresh, error: loadError } = useAdminState("inventory");
  const [deltas, setDeltas] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleAdjust = async (productId: string) => {
    setError("");
    setMessage("");
    const delta = Number(deltas[productId] || 0);
    const reason = reasons[productId]?.trim() || "Manual admin restock / audit";
    if (!delta) {
      setError("Enter a positive or negative stock adjustment.");
      return;
    }
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, delta, reason }),
      });
      const body = (await res.json()) as { error?: string; stockQuantity?: number };
      if (!res.ok) {
        setError(body.error || "Adjustment failed.");
      } else {
        setMessage(`Stock updated to ${body.stockQuantity} units.`);
        setDeltas((p) => ({ ...p, [productId]: "" }));
        setReasons((p) => ({ ...p, [productId]: "" }));
        await refresh();
      }
    } catch {
      setError("Could not confirm the adjustment. Refresh stock before retrying.");
    }
  };

  if (!loading && loadError) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  const visibleRows = data.products.filter(row =>
    [row.name, row.brand].join(" ").toLowerCase().includes(searchText.trim().toLowerCase())
  );

  return (
    <div className="bb-admin bb-inventory space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Stock Control
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Inventory Management
        </h1>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="bb-directory">
        <input type="search" aria-label="Search by product or brand" placeholder="Search by product or brand"
          value={searchText} onChange={event => setSearchText(event.target.value)} />
        <span role="status">{visibleRows.length} of {data.products.length} results</span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5E7EB] bg-[#F4F6FA] text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            <tr>
              <th className="px-5 py-3.5">Product</th>
              <th className="px-5 py-3.5">Current Stock</th>
              <th className="px-5 py-3.5">Adjustment (+/-)</th>
              <th className="px-5 py-3.5">Reason</th>
              <th className="px-5 py-3.5 text-right">Apply</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {visibleRows.map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-3.5">
                  <p className="font-semibold text-[#111827]">{p.name}</p>
                  <p className="text-xs text-[#64748B]">{p.brand}</p>
                </td>
                <td className="px-5 py-3.5">
                  <Badge
                    variant={
                      p.stockQuantity === 0
                        ? "neutral"
                        : p.stockQuantity <= p.lowStockThreshold
                        ? "blue"
                        : "success"
                    }
                  >
                    {p.stockQuantity === 0
                      ? "Out of Stock"
                      : `${p.stockQuantity} units`}
                  </Badge>
                </td>
                <td className="px-5 py-3.5">
                  <input
                    type="number"
                    value={deltas[p.id] || ""}
                    onChange={(e) =>
                      setDeltas((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    placeholder="+10 or -2"
                    className="h-9 w-28 rounded-lg border border-[#E5E7EB] px-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </td>
                <td className="px-5 py-3.5">
                  <input
                    type="text"
                    value={reasons[p.id] || ""}
                    onChange={(e) =>
                      setReasons((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    placeholder="Restock / damage audit"
                    className="h-9 w-48 rounded-lg border border-[#E5E7EB] px-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </td>
                <td className="px-5 py-3.5 text-right">
                  <Button size="sm" onClick={() => handleAdjust(p.id)}>
                    Update
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* History */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
        <h2 className="text-base font-bold text-[#111827]">
          Inventory Transaction History
        </h2>
        <div className="mt-4 divide-y divide-[#E5E7EB] text-sm">
          {data.inventoryTransactions.slice(0, 15).map((tx) => (
            <div
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div>
                <p className="font-medium text-[#111827]">{tx.productName}</p>
                <p className="text-xs text-[#64748B]">
                  {tx.type.replace(/_/g, " ")} &middot; {tx.reason}
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`font-semibold ${
                    tx.quantity >= 0 ? "text-emerald-700" : "text-red-600"
                  }`}
                >
                  {tx.quantity >= 0 ? `+${tx.quantity}` : tx.quantity}
                </span>
                <p className="text-xs text-[#64748B]">
                  Bal: {tx.balanceAfter}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
