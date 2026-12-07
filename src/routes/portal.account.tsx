import { createFileRoute } from "@tanstack/react-router";

import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { PushNotificationsCard } from "@/components/PushNotifications";

export const Route = createFileRoute("/portal/account")({
  component: PortalAccount,
});

function PortalAccount() {
  const { account } = Route.useRouteContext();
  return (
    <div className="max-w-xl">
      <PushNotificationsCard className="mb-10" />
      <p className="mb-8 text-muted-foreground">
        If you opened a sign-in link from the club, set your own password here so you can sign in
        again later.
      </p>
      <ChangePasswordForm email={account.email} />
    </div>
  );
}
