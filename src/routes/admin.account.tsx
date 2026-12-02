import { createFileRoute } from "@tanstack/react-router";

import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export const Route = createFileRoute("/admin/account")({
  component: AccountPage,
});

function AccountPage() {
  const { account } = Route.useRouteContext();
  return (
    <div className="max-w-md">
      <h1 className="text-4xl">Account</h1>
      <p className="mt-2 mb-10 break-words text-muted-foreground">Signed in as {account.email}</p>
      <ChangePasswordForm email={account.email} />
    </div>
  );
}
