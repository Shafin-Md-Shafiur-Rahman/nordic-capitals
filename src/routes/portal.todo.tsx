import { createFileRoute } from "@tanstack/react-router";

import { MyWorkToDo } from "@/components/work-tasks";
import { usePortalSubject } from "@/lib/portal-subject";

export const Route = createFileRoute("/portal/todo")({
  component: TodoPage,
});

export function TodoPage() {
  const { playerId, readOnly } = usePortalSubject();
  return <MyWorkToDo playerId={playerId} readOnly={readOnly} />;
}
