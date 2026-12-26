import { requireStaff } from "@/lib/auth";
import { AdminBackupAndStorageSettings } from "@/components/admin/AdminBackupAndStorageSettings";
import { ShopOwnerForm } from "./ShopOwnerForm";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  if (staff.role !== "SUPER_ADMIN") return children;
  return <>
    {children}
    <ShopOwnerForm />
    <AdminBackupAndStorageSettings />
  </>;
}
