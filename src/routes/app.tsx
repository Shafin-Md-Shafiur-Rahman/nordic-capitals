import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { canUseDashboard, getAccount, isPlayer } from "@/lib/account";

// Where the installed app opens: the player page, the dashboard or sign-in.
export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [{ title: "Nordic Capitals" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AppStart,
});

function AppStart() {
  const navigate = useNavigate();
  useEffect(() => {
    let cancelled = false;
    getAccount()
      .catch(() => null)
      .then((account) => {
        if (cancelled) return;
        const to =
          account && isPlayer(account)
            ? "/portal"
            : account && canUseDashboard(account)
              ? "/admin"
              : "/signin";
        void navigate({ to, replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <p className="mx-auto max-w-4xl px-4 py-16 text-muted-foreground" role="status">
      Opening…
    </p>
  );
}
