import { Suspense } from "react";
import { AdminProductForm } from "@/components/admin/AdminProductForm";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
      <AdminProductForm mode="edit" productId={id} />
    </Suspense>
  );
}
