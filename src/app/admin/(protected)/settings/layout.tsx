import { requireStaff } from "@/lib/auth";
import { SettingsAccess } from "./SettingsAccess";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const staff = await requireStaff();
  return (
    <SettingsAccess superAdmin={staff.role === "SUPER_ADMIN"}>
      {children}
    </SettingsAccess>
  );
}
