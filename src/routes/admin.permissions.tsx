import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";

import {
  DataTable,
  LoadError,
  Loading,
  PageHeader,
  SectionTitle,
  SuperAdminOnly,
  td,
  th,
} from "@/components/admin/ui";
import { supabase } from "@/integrations/supabase/client";
import { describeError, unwrap } from "@/lib/admin";
import { adminModules, moduleLabels, playerModules, type Module } from "@/lib/account";

export const Route = createFileRoute("/admin/permissions")({
  component: () => (
    <SuperAdminOnly>
      <PermissionsPage />
    </SuperAdminOnly>
  ),
});

type Role = "admin" | "player";

function useAccess() {
  return useQuery({
    queryKey: ["role-module-access"],
    queryFn: async () =>
      unwrap(await supabase.from("role_module_access").select("role, module, allowed")),
  });
}

function PermissionsPage() {
  const { data, isPending, error } = useAccess();

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Permissions"
        description="Choose what admins and players can use. Super admins can always use everything. Changes apply the next time someone opens a page (within a minute)."
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <ModuleTable
            title="Admins"
            role="admin"
            modules={adminModules}
            rows={data}
            note="Admins, Club, Payment account, Media partners and Permissions are always super-admin only."
          />
          <ModuleTable
            title="Players"
            role="player"
            modules={playerModules}
            rows={data}
            note="What players see on their own player page after signing in."
          />
        </>
      )}
    </div>
  );
}

function ModuleTable({
  title,
  role,
  modules,
  rows,
  note,
}: {
  title: string;
  role: Role;
  modules: readonly Module[];
  rows: { role: string; module: string; allowed: boolean }[];
  note: string;
}) {
  const queryClient = useQueryClient();

  async function toggle(module: Module, allowed: boolean) {
    const { error } = await supabase
      .from("role_module_access")
      .update({ allowed })
      .eq("role", role)
      .eq("module", module);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["role-module-access"] });
    toast.success(
      `${moduleLabels[module]} ${allowed ? "switched on" : "switched off"} for ${title.toLowerCase()}`,
    );
  }

  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <DataTable caption={`${title} permissions`}>
        <thead>
          <tr>
            <th scope="col" className={th}>
              Module
            </th>
            <th scope="col" className={`${th} w-32 text-right`}>
              Can use
            </th>
          </tr>
        </thead>
        <tbody>
          {modules.map((module) => {
            const allowed = rows.some((r) => r.role === role && r.module === module && r.allowed);
            const id = `perm-${role}-${module}`;
            return (
              <tr key={module} className="group">
                <th scope="row" className={`${td} font-semibold`}>
                  <label htmlFor={id}>{moduleLabels[module]}</label>
                </th>
                <td className={`${td} text-right`}>
                  <input
                    id={id}
                    type="checkbox"
                    className="size-5 accent-[var(--color-navy)]"
                    checked={allowed}
                    onChange={(e) => void toggle(module, e.target.checked)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      <p className="mt-2 text-sm text-muted-foreground">{note}</p>
    </section>
  );
}
