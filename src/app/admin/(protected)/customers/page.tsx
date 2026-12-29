"use client";

import { useState } from "react";

import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";
import { Badge } from "@/components/ui/Badge";

export default function AdminCustomersPage() {
  const [searchText, setSearchText] = useState("");
  const { data, loading, refresh, error: loadError } = useAdminState("customers");

  if (!loading && loadError) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  const visibleRows = data.customers.filter(row =>
    [row.name, row.email, row.phone].join(" ").toLowerCase().includes(searchText.trim().toLowerCase())
  );

  return (
    <div className="bb-admin bb-customers space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Customer Directory
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Customers
        </h1>
      </div>

      <div className="bb-directory">
        <input type="search" aria-label="Search by name, email or phone" placeholder="Search by name, email or phone"
          value={searchText} onChange={event => setSearchText(event.target.value)} />
        <span role="status">{visibleRows.length} of {data.customers.length} results</span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5E7EB] bg-[#F4F6FA] text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            <tr>
              <th className="px-5 py-3.5">Customer</th>
              <th className="px-5 py-3.5">Phone</th>
              <th className="px-5 py-3.5">Orders</th>
              <th className="px-5 py-3.5">Repairs</th>
              <th className="px-5 py-3.5">Total Spent</th>
              <th className="px-5 py-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {visibleRows.map((c) => (
              <tr key={c.id}>
                <td className="px-5 py-3.5">
                  <p className="font-semibold text-[#111827]">{c.name}</p>
                  <p className="text-xs text-[#64748B]">{c.email}</p>
                </td>
                <td className="px-5 py-3.5 text-[#64748B]">
                  {c.phone || "—"}
                </td>
                <td className="px-5 py-3.5 font-medium text-[#111827]">
                  {c.orderCount}
                </td>
                <td className="px-5 py-3.5 font-medium text-[#111827]">
                  {c.repairCount}
                </td>
                <td className="px-5 py-3.5 font-bold text-[#111827]">
                  {formatINR(c.totalSpent)}
                </td>
                <td className="px-5 py-3.5">
                  <Badge variant={c.isActive ? "success" : "neutral"}>
                    {c.isActive ? "Active" : "Inactive"}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
