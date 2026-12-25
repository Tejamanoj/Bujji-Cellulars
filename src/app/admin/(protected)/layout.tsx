import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireAdmin } from "@/lib/auth";

/**
 * Blocks on the server under Next.js 16 Cache Components so no static shell,
 * sidebar, or protected admin content is ever streamed before active session
 * and database-backed role/sessionVersion verification succeeds.
 */
export const instant = false;

export default async function ProtectedAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  try {
    await requireAdmin();
  } catch {
    redirect("/admin/login");
  }

  return <AdminShell>{children}</AdminShell>;
}
