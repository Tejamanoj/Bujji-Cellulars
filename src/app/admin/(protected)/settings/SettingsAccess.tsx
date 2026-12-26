"use client";

import { createContext, useContext } from "react";

const Access = createContext(false);

export function SettingsAccess({
  superAdmin,
  children,
}: {
  superAdmin: boolean;
  children: React.ReactNode;
}) {
  return <Access.Provider value={superAdmin}>{children}</Access.Provider>;
}

export function useSuperAdminSettings() {
  return useContext(Access);
}
