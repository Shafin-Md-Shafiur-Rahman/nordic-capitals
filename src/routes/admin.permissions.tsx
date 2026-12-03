import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";

import {
  DataTable,
  LoadError,
  Loading,
  PageHeader,
  SectionTitle,
  td,
  th,
  ModuleOnly,
} from "@/components/admin/ui";
import { supabase } from "@/integrations/supabase/client";
import { describeError, unwrap } from "@/lib/admin";
import { moduleLabels, playerModules, type Module } from "@/lib/account";

export const Route = createFileRoute("/admin/permissions")({
  component: () => (
    <ModuleOnly module="permissions">
      <PermissionsPage />
    </ModuleOnly>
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
        description="Choose what players can use on their player page. Super admins can always use everything. Changes apply the next time someone opens a page (within a minute)."
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <p className="mt-6 rounded-md border border-border bg-card p-4 text-sm">
            Admin permissions are set per admin role on the{" "}
            <Link to="/admin/admins" className="font-semibold underline underline-offset-4">
              Admins
            </Link>{" "}
            page.
          </p>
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
