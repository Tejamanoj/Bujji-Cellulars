import { Suspense } from "react";
import { AdminProductForm } from "@/components/admin/AdminProductForm";

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ duplicate?: string }>;
}) {
  const sp = await searchParams;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
      <AdminProductForm mode="create" duplicateId={sp.duplicate || null} />
    </Suspense>
  );
}
