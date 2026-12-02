import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  DataTable,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  PageHeader,
  SelectField,
  SuperAdminOnly,
  td,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { InviteLink } from "@/components/admin/invite-link";
import { callFunction, formatDate } from "@/lib/admin";

export const Route = createFileRoute("/admin/admins")({
  component: () => (
    <SuperAdminOnly>
      <AdminsPage />
    </SuperAdminOnly>
  ),
});

type AdminRole = "admin" | "super_admin";
type AdminRow = {
  userId: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  addedAt: string;
  lastSignInAt: string | null;
  hasSignedIn: boolean;
};

const roleLabels: Record<AdminRole, string> = { admin: "Admin", super_admin: "Super admin" };

/** Calls the admin-users Edge Function; it checks that the caller is a super admin. */
function callAdminUsers<T>(body: Record<string, unknown>) {
  return callFunction<T>("admin-users", body);
}

function useAdmins() {
  return useQuery({
    queryKey: ["admins"],
    queryFn: async () => (await callAdminUsers<{ admins: AdminRow[] }>({ action: "list" })).admins,
  });
}

function AdminsPage() {
  const { account } = Route.useRouteContext();
  const { data, isPending, error } = useAdmins();
  const queryClient = useQueryClient();
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);

  async function update(admin: AdminRow, changes: { role?: AdminRole; isActive?: boolean }) {
    try {
      await callAdminUsers({ action: "update", userId: admin.userId, ...changes });
      await queryClient.invalidateQueries({ queryKey: ["admins"] });
      toast.success(
        changes.isActive === undefined
          ? `${admin.email} is now ${roleLabels[changes.role!]}`
          : changes.isActive
            ? `${admin.email} is active again`
            : `${admin.email} is switched off and can't sign in`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the change.");
    }
  }

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Admins"
        description="People who can use this dashboard. Admins handle players, payments, subscriptions, finance and notifications. Super admins can also manage admins, the club profile and the payment account."
        actions={<AddAdminButton onLink={setLink} />}
      />

      {link && <InviteLink email={link.email} url={link.url} onClose={() => setLink(null)} />}

      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No admins yet.</Empty>
        ) : (
          <DataTable caption="Admins">
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Email
                </th>
                <th scope="col" className={th}>
                  Role
                </th>
                <th scope="col" className={th}>
                  Status
                </th>
                <th scope="col" className={`${th} hidden md:table-cell`}>
                  Last sign-in
                </th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((admin) => {
                const isMe = admin.userId === account.userId;
                return (
                  <tr key={admin.userId} className="group">
                    <th scope="row" className={`${td} font-semibold break-all`}>
                      {admin.email}
                      {isMe && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          (you)
                        </span>
                      )}
                    </th>
                    <td className={td}>
                      {isMe ? (
                        roleLabels[admin.role]
                      ) : (
                        <select
                          aria-label={`Role for ${admin.email}`}
                          value={admin.role}
                          onChange={(e) => update(admin, { role: e.target.value as AdminRole })}
                          className="field-control h-8 w-auto px-2 text-sm"
                        >
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super admin</option>
                        </select>
                      )}
                    </td>
                    <td className={td}>
                      {admin.isActive ? (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td
                      className={`${td} hidden whitespace-nowrap text-muted-foreground md:table-cell`}
                    >
                      {admin.lastSignInAt
                        ? formatDate(admin.lastSignInAt.slice(0, 10))
                        : "Not signed in yet"}
                    </td>
                    <td className={`${td} text-right`}>
                      {!isMe && (
                        <Button
                          size="sm"
                          variant={admin.isActive ? "secondary" : "default"}
                          onClick={() => {
                            if (
                              admin.isActive &&
                              !window.confirm(
                                `Switch off ${admin.email}? They won't be able to sign in until you switch them on again.`,
                              )
                            )
                              return;
                            void update(admin, { isActive: !admin.isActive });
                          }}
                        >
                          {admin.isActive ? "Make inactive" : "Make active"}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          You can't change your own role or switch yourself off.
        </p>
      </div>
    </div>
  );
}

function AddAdminButton({ onLink }: { onLink: (link: { email: string; url: string }) => void }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Add admin"
      description="You'll get a one-time link to send them. They open it, then set their own password on the My account page."
      submitLabel="Add admin"
      trigger={
        <Button>
          <Plus aria-hidden /> Add admin
        </Button>
      }
      onSubmit={async (form) => {
        const email = String(form.get("email") ?? "").trim();
        const role = String(form.get("role")) as AdminRole;
        try {
          const result = await callAdminUsers<{ ok: true; link: string | null }>({
            action: "invite",
            email,
            role,
            redirectTo: `${window.location.origin}/admin/account`,
          });
          await queryClient.invalidateQueries({ queryKey: ["admins"] });
          if (result.link) onLink({ email, url: result.link });
          toast.success(
            result.link
              ? "Admin added. Send them the link."
              : "Admin added. They can sign in with their existing password.",
          );
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : "Couldn't add the admin.";
        }
      }}
    >
      <Field label="Email" name="email" type="email" required autoComplete="off" />
      <SelectField label="Role" name="role" defaultValue="admin">
        <option value="admin">Admin</option>
        <option value="super_admin">Super admin</option>
      </SelectField>
    </FormDialog>
  );
}
