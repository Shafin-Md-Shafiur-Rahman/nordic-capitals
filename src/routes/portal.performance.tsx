import { createFileRoute } from "@tanstack/react-router";

import { PlayerPerformance } from "@/components/performance";
import { usePortalSubject } from "@/lib/portal-subject";

export const Route = createFileRoute("/portal/performance")({
  component: PerformancePage,
});

export function PerformancePage() {
  const { playerId } = usePortalSubject();
  return <PlayerPerformance playerId={playerId} />;
}
