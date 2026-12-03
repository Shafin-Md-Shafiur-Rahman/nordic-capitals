// Whose player page is being shown. The player page sets it to the signed-in
// player; the dashboard's "View as player" sets it to another player, read-only.

import { createContext, useContext, type ReactNode } from "react";

import type { Module } from "@/lib/account";

export type PortalSubject = {
  playerId: string | null;
  /** Signed-in account; used for uploads in the player's own folder. */
  userId: string | null;
  /** True in the dashboard preview: no editing, uploading or withdrawing. */
  readOnly: boolean;
  can: (module: Module) => boolean;
};

const PortalSubjectContext = createContext<PortalSubject | null>(null);

export function PortalSubjectProvider({
  value,
  children,
}: {
  value: PortalSubject;
  children: ReactNode;
}) {
  return <PortalSubjectContext.Provider value={value}>{children}</PortalSubjectContext.Provider>;
}

export function usePortalSubject() {
  const subject = useContext(PortalSubjectContext);
  if (!subject) throw new Error("usePortalSubject needs a PortalSubjectProvider");
  return subject;
}
