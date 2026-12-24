export type AppRole =
  | "OWNER"
  | "ADMIN"
  | "STAFF"
  | "REPAIR_TECHNICIAN"
  | "CUSTOMER";

export type Permission =
  | "admin:access"
  | "products:read"
  | "products:write"
  | "products:delete"
  | "inventory:manage"
  | "orders:read"
  | "orders:update"
  | "payments:verify"
  | "repairs:manage"
  | "customizations:manage"
  | "customers:read"
  | "staff:manage"
  | "settings:manage";

const ROLE_PERMISSIONS: Record<AppRole, Permission[]> = {
  OWNER: [
    "admin:access",
    "products:read",
    "products:write",
    "products:delete",
    "inventory:manage",
    "orders:read",
    "orders:update",
    "payments:verify",
    "repairs:manage",
    "customizations:manage",
    "customers:read",
    "staff:manage",
    "settings:manage",
  ],
  ADMIN: [
    "admin:access",
    "products:read",
    "products:write",
    "products:delete",
    "inventory:manage",
    "orders:read",
    "orders:update",
    "payments:verify",
    "repairs:manage",
    "customizations:manage",
    "customers:read",
  ],
  STAFF: [
    "admin:access",
    "products:read",
    "products:write",
    "inventory:manage",
    "orders:read",
    "orders:update",
    "customizations:manage",
  ],
  REPAIR_TECHNICIAN: [
    "admin:access",
    "repairs:manage",
    "products:read",
  ],
  CUSTOMER: [],
};

export function hasPermission(role: string, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as AppRole] ?? [];
  return perms.includes(permission);
}

export function isStaffRole(role: string): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "STAFF" || role === "REPAIR_TECHNICIAN";
}
