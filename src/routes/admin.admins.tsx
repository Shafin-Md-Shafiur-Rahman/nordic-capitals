import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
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
  SectionTitle,
  SelectField,
  td,
  th,
  ModuleOnly,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { InviteLink } from "@/components/admin/invite-link";
import { PlayerPicker } from "@/components/admin/PlayerPicker";
import { supabase } from "@/integrations/supabase/client";
import {
  adminModuleGroups,
  adminModules,
  isSuperAdmin,
  moduleLabels,
  type Module,
} from "@/lib/account";
import { callFunction, describeError, formatDate, unwrap } from "@/lib/admin";

export const Route = createFileRoute("/admin/admins")({
  component: () => (
    <ModuleOnly module="admins">
      <AdminsPage />
    </ModuleOnly>
  ),
});

type AdminRole = "admin" | "super_admin";
type AdminRow = {
  userId: string;
  email: string;
  role: AdminRole;
  adminRoleId: string | null;
  playerId: string | null;
  playerName: string | null;
  isActive: boolean;
  addedAt: string;
  lastSignInAt: string | null;
  hasSignedIn: boolean;
};
type RoleWithModules = { id: string; name: string; modules: Set<Module> };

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

function useAdminRoles() {
  return useQuery({
    queryKey: ["admin-roles"],
    queryFn: async () => {
      const [roles, modules] = await Promise.all([
        supabase.from("admin_roles").select("id, name").order("name"),
        supabase.from("admin_role_modules").select("role_id, module"),
      ]);
      const byRole = new Map<string, Set<Module>>();
      for (const m of unwrap(modules)) {
        if (!byRole.has(m.role_id)) byRole.set(m.role_id, new Set());
        byRole.get(m.role_id)!.add(m.module as Module);
      }
      return unwrap(roles).map((r): RoleWithModules => ({
        ...r,
        modules: byRole.get(r.id) ?? new Set(),
      }));
    },
  });
}

function usePickablePlayers() {
  return useQuery({
    queryKey: ["admins", "players"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("players")
          .select("id, first_name, last_name, email, is_active")
          .eq("status", "approved")
          .order("first_name"),
      ),
  });
}

/** "super_admin" or "role:<id>": one select covers both kinds of access. */
function accessValue(admin: { role: AdminRole; adminRoleId: string | null }) {
  return admin.role === "super_admin" ? "super_admin" : `role:${admin.adminRoleId ?? ""}`;
}
function parseAccess(value: string): { role: AdminRole; adminRoleId: string | null } {
  return value === "super_admin"
    ? { role: "super_admin", adminRoleId: null }
    : { role: "admin", adminRoleId: value.slice("role:".length) || null };
}

function AccessOptions({ roles, withSuper }: { roles: RoleWithModules[]; withSuper: boolean }) {
  return (
    <>
      {withSuper && <option value="super_admin">Super admin (everything)</option>}
      {roles.map((r) => (
        <option key={r.id} value={`role:${r.id}`}>
          {r.name}
        </option>
      ))}
    </>
  );
}

function AdminsPage() {
  const { account } = Route.useRouteContext();
  const callerIsSuper = isSuperAdmin(account);
  const { data, isPending, error } = useAdmins();
  const roles = useAdminRoles();
  const queryClient = useQueryClient();
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const roleName = new Map((roles.data ?? []).map((r) => [r.id, r.name]));

  async function update(
    admin: AdminRow,
    changes: { role?: AdminRole; adminRoleId?: string | null; isActive?: boolean },
  ) {
    try {
      await callAdminUsers({ action: "update", userId: admin.userId, ...changes });
      await queryClient.invalidateQueries({ queryKey: ["admins"] });
      toast.success(
        changes.isActive === undefined
          ? `${admin.playerName ?? admin.email} is now ${changes.role === "super_admin" ? "Super admin" : (roleName.get(changes.adminRoleId ?? "") ?? "Admin")}`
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
        description="People who can use this dashboard and what each can do. Create admin roles, tick the menus each role can use, then give people a role. Super admins can use everything, and only they can add or change super admins."
        actions={
          <AddAdminButton
            withSuper={callerIsSuper}
            onLink={setLink}
            roles={roles.data ?? []}
            disabled={!roles.data || roles.data.length === 0}
          />
        }
      />

      {link && <InviteLink email={link.email} url={link.url} onClose={() => setLink(null)} />}

      <SectionTitle>People</SectionTitle>
      <div>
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
                  Person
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
                // Only super admins can change super admins.
                const locked = isMe || (!callerIsSuper && admin.role === "super_admin");
                return (
                  <tr key={admin.userId} className="group">
                    <th scope="row" className={`${td} font-semibold break-all`}>
                      {admin.playerName ?? admin.email}
                      {isMe && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          (you)
                        </span>
                      )}
                      {admin.playerName && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {admin.email} · player
                        </span>
                      )}
                    </th>
                    <td className={td}>
                      {locked ? (
                        admin.role === "super_admin" ? (
                          "Super admin"
                        ) : (
                          (roleName.get(admin.adminRoleId ?? "") ?? "Admin")
                        )
                      ) : (
                        <select
                          aria-label={`Role for ${admin.email}`}
                          value={accessValue(admin)}
                          onChange={(e) => update(admin, parseAccess(e.target.value))}
                          className="field-control h-8 w-auto px-2 text-sm"
                        >
                          {admin.role === "admin" && !admin.adminRoleId && (
                            <option value="role:">Choose a role</option>
                          )}
                          <AccessOptions roles={roles.data ?? []} withSuper={callerIsSuper} />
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
                      {!locked && (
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

      <RolesSection roles={roles} admins={data ?? []} />
    </div>
  );
}

function AddAdminButton({
  onLink,
  roles,
  disabled,
  withSuper,
}: {
  withSuper: boolean;
  onLink: (link: { email: string; url: string }) => void;
  roles: RoleWithModules[];
  disabled: boolean;
}) {
  const queryClient = useQueryClient();
  const players = usePickablePlayers();
  const [from, setFrom] = useState<"player" | "email">("player");
  return (
    <FormDialog
      title="Add admin"
      description="Search for a player to make them an admin, or add someone by email. If they haven't signed in before you'll get a one-time link to send them."
      submitLabel="Add admin"
      trigger={
        <Button disabled={disabled}>
          <Plus aria-hidden /> Add admin
        </Button>
      }
      onSubmit={async (form) => {
        const access = parseAccess(String(form.get("access") ?? ""));
        const playerId = String(form.get("player_id") ?? "");
        const email = String(form.get("email") ?? "").trim();
        if (from === "player" && !playerId) return "Search for the player and pick them.";
        try {
          const result = await callAdminUsers<{ ok: true; link: string | null }>({
            action: "invite",
            ...(from === "player" ? { playerId } : { email }),
            role: access.role,
            adminRoleId: access.adminRoleId,
            redirectTo: `${window.location.origin}/admin/account`,
          });
          await queryClient.invalidateQueries({ queryKey: ["admins"] });
          const who =
            from === "player"
              ? (players.data?.find((p) => p.id === playerId)?.email ?? "the player")
              : email;
          if (result.link) onLink({ email: who, url: result.link });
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
      <div
        role="radiogroup"
        aria-label="Add from"
        className="inline-flex gap-1 rounded-lg bg-muted p-1"
      >
        {(
          [
            ["player", "From a player"],
            ["email", "By email"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={from === key}
            onClick={() => setFrom(key)}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${from === key ? "bg-card text-navy shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-navy"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {from === "player" ? (
        players.isPending ? (
          <Loading />
        ) : (
          <PlayerPicker
            label="Player"
            name="player_id"
            players={players.data ?? []}
            help="They keep their player page and can switch between admin and player."
          />
        )
      ) : (
        <Field label="Email" name="email" type="email" required autoComplete="off" />
      )}
      <SelectField
        label="Role"
        name="access"
        defaultValue={roles[0] ? `role:${roles[0].id}` : "super_admin"}
      >
        <AccessOptions roles={roles} withSuper={withSuper} />
      </SelectField>
    </FormDialog>
  );
}

function ModuleCheckboxes({
  checked,
  onToggle,
  name,
}: {
  /** Controlled: the role's current modules. Leave out for a new role (all ticked). */
  checked?: Set<Module>;
  onToggle?: (module: Module, allowed: boolean) => void;
  name?: string;
}) {
  return (
    <div className="space-y-3">
      {adminModuleGroups.map((group) => (
        <fieldset key={group.label}>
          <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {group.label}
          </legend>
          <div className="grid gap-0.5 sm:grid-cols-2">
            {group.modules.map((module) => (
              <label
                key={module}
                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-secondary"
              >
                <input
                  type="checkbox"
                  name={name}
                  value={module}
                  className="size-4 accent-[var(--color-navy)]"
                  {...(checked
                    ? {
                        checked: checked.has(module),
                        onChange: (e) => onToggle?.(module, e.target.checked),
                      }
                    : { defaultChecked: true })}
                />
                {moduleLabels[module]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function RolesSection({
  roles,
  admins,
}: {
  roles: ReturnType<typeof useAdminRoles>;
  admins: AdminRow[];
}) {
  return (
    <section className="mt-10">
      <SectionTitle actions={<CreateRoleButton />}>Admin roles and permissions</SectionTitle>
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">
        Tick what each role can use. Changes save straight away and apply the next time its admins
        open a page.
      </p>
      {roles.isPending ? (
        <Loading />
      ) : roles.error ? (
        <LoadError error={roles.error} />
      ) : roles.data.length === 0 ? (
        <Empty>No roles yet. Create one to add admins.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.data.map((role) => (
            <RoleCard
              key={role.id}
              role={role}
              people={admins.filter((a) => a.role === "admin" && a.adminRoleId === role.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function RoleCard({ role, people }: { role: RoleWithModules; people: AdminRow[] }) {
  const queryClient = useQueryClient();

  async function toggle(module: Module, allowed: boolean) {
    const { error } = allowed
      ? await supabase.from("admin_role_modules").insert({ role_id: role.id, module })
      : await supabase
          .from("admin_role_modules")
          .delete()
          .eq("role_id", role.id)
          .eq("module", module);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["admin-roles"] });
    toast.success(`${moduleLabels[module]} ${allowed ? "on" : "off"} for ${role.name}`);
  }

  async function rename() {
    const name = window.prompt("New name for this role", role.name)?.trim();
    if (!name || name === role.name) return;
    const { error } = await supabase.from("admin_roles").update({ name }).eq("id", role.id);
    if (error)
      return toast.error(
        error.code === "23505" ? "A role with that name already exists." : describeError(error),
      );
    await queryClient.invalidateQueries({ queryKey: ["admin-roles"] });
  }

  async function remove() {
    if (!window.confirm(`Delete the role ${role.name}?`)) return;
    const { error } = await supabase.from("admin_roles").delete().eq("id", role.id);
    if (error)
      return toast.error(
        error.code === "23503"
          ? "Someone still has this role. Give them another role first."
          : describeError(error),
      );
    await queryClient.invalidateQueries({ queryKey: ["admin-roles"] });
    toast.success(`${role.name} deleted`);
  }

  return (
    <article className="rounded-xl border border-border bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-xl text-navy">
            <ShieldCheck className="size-5 text-primary" aria-hidden /> {role.name}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {people.length === 0
              ? "Nobody has this role yet"
              : people.map((p) => p.playerName ?? p.email).join(", ")}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button size="icon" variant="ghost" aria-label={`Rename ${role.name}`} onClick={rename}>
            <Pencil aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="text-destructive"
            aria-label={`Delete ${role.name}`}
            disabled={people.length > 0}
            title={people.length > 0 ? "Give its admins another role first" : undefined}
            onClick={remove}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>
      <div className="mt-4">
        <ModuleCheckboxes checked={role.modules} onToggle={(m, on) => void toggle(m, on)} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {role.modules.size} of {adminModules.length} permissions
      </p>
    </article>
  );
}

function CreateRoleButton() {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Create admin role"
      description="Every menu is ticked to start with, like a super admin. Untick what this role shouldn't use."
      submitLabel="Create role"
      trigger={
        <Button size="sm" variant="secondary">
          <Plus aria-hidden /> Create role
        </Button>
      }
      onSubmit={async (form) => {
        const name = String(form.get("name") ?? "").trim();
        if (!name) return "Give the role a name.";
        const modules = form.getAll("module").map(String);
        const { data, error } = await supabase
          .from("admin_roles")
          .insert({ name })
          .select("id")
          .single();
        if (error)
          return error.code === "23505"
            ? "A role with that name already exists."
            : describeError(error);
        if (modules.length > 0) {
          const { error: modulesError } = await supabase
            .from("admin_role_modules")
            .insert(modules.map((module) => ({ role_id: data.id, module })));
          if (modulesError) return describeError(modulesError);
        }
        await queryClient.invalidateQueries({ queryKey: ["admin-roles"] });
        toast.success(`${name} created`);
        return null;
      }}
    >
      <Field label="Role name" name="name" required maxLength={60} placeholder="e.g. Treasurer" />
      <div>
        <p className="mb-2 text-sm font-semibold">Permissions, one per menu</p>
        <div className="max-h-[50vh] overflow-y-auto rounded-md border border-border p-3">
          <ModuleCheckboxes name="module" />
        </div>
      </div>
    </FormDialog>
  );
}
