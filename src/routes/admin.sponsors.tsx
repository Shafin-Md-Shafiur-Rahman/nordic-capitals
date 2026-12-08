import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  PageHeader,
  ModuleOnly,
} from "@/components/admin/ui";
import { FileField } from "@/components/FileInput";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull } from "@/lib/admin";
import {
  sponsorsQuery,
  removeSiteMedia,
  siteMediaUrl,
  uploadSiteMedia,
  type Sponsor,
} from "@/lib/site-content";

export const Route = createFileRoute("/admin/sponsors")({
  component: () => (
    <ModuleOnly module="sponsors">
      <SponsorsPage />
    </ModuleOnly>
  ),
});

function SponsorsPage() {
  const { data, isPending, error } = useQuery(sponsorsQuery);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Sponsorship"
        description="Sponsors are shown under Sponsorship, below the media partners on the home and club pages, in this order. Put the level in the description, e.g. Title sponsor or Co-sponsor."
        actions={<SponsorDialog nextOrder={(data?.length ?? 0) + 1} />}
      />
      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No sponsors yet.</Empty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.map((partner) => {
              const logo = siteMediaUrl(partner.logo_path);
              return (
                <li
                  key={partner.id}
                  className="flex items-center gap-4 rounded-xl border border-border bg-card shadow-card p-4"
                >
                  <div className="flex size-20 shrink-0 items-center justify-center rounded-md bg-muted p-2">
                    {logo ? (
                      <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <span className="text-center text-xs text-muted-foreground">No logo</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-navy">{partner.name}</p>
                    {partner.description && (
                      <p className="text-sm text-muted-foreground">{partner.description}</p>
                    )}
                    {partner.website_url && (
                      <a
                        href={partner.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm break-all underline underline-offset-4"
                      >
                        {partner.website_url.replace(/^https?:\/\//, "")}
                      </a>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <SponsorDialog partner={partner} nextOrder={partner.sort_order} />
                    <DeleteButton partner={partner} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function SponsorDialog({ partner, nextOrder }: { partner?: Sponsor; nextOrder: number }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={partner ? `Edit ${partner.name}` : "Add sponsor"}
      submitLabel={partner ? "Save" : "Add"}
      trigger={
        partner ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${partner.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add sponsor
          </Button>
        )
      }
      onSubmit={async (form) => {
        const name = emptyToNull(form.get("name"));
        if (!name) return "Enter the sponsor's name.";
        const website = emptyToNull(form.get("website_url"));
        if (website && !/^https?:\/\//i.test(website))
          return "The website should start with https://";

        let logoPath = partner?.logo_path ?? null;
        const file = form.get("logo");
        if (file instanceof File && file.size > 0) {
          try {
            logoPath = await uploadSiteMedia("sponsors", file);
          } catch (e) {
            return e instanceof Error ? e.message : "The logo couldn't be uploaded.";
          }
        }
        if (form.get("remove_logo") === "on") logoPath = null;

        const values = {
          name,
          description: emptyToNull(form.get("description")),
          website_url: website,
          sort_order: Number(form.get("sort_order")) || 0,
          logo_path: logoPath,
        };
        const { error } = partner
          ? await supabase.from("sponsors").update(values).eq("id", partner.id)
          : await supabase.from("sponsors").insert(values);
        if (error) {
          if (logoPath !== partner?.logo_path) await removeSiteMedia(logoPath);
          return describeError(error);
        }
        if (partner?.logo_path && logoPath !== partner.logo_path)
          await removeSiteMedia(partner.logo_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success(partner ? "Saved" : "Sponsor added");
        return null;
      }}
    >
      <Field label="Name" name="name" required maxLength={100} defaultValue={partner?.name} />
      <Field
        label="Sponsorship level"
        name="description"
        maxLength={150}
        help="e.g. Title sponsor, Co-sponsor, Gold sponsor"
        defaultValue={partner?.description ?? ""}
      />
      <Field
        label="Website (optional)"
        name="website_url"
        type="url"
        placeholder="https://"
        defaultValue={partner?.website_url ?? ""}
      />
      <Field
        label="Order"
        name="sort_order"
        type="number"
        min={0}
        help="Lower numbers come first."
        defaultValue={partner?.sort_order ?? nextOrder}
      />
      <FileField
        label="Logo"
        name="logo"
        accept="image/png,image/jpeg,image/webp"
        help="PNG with a transparent background works best. Max 5 MB."
      />
      {partner?.logo_path && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="remove_logo" className="size-4" /> Remove current logo
        </label>
      )}
    </FormDialog>
  );
}

function DeleteButton({ partner }: { partner: Sponsor }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive"
      aria-label={`Remove ${partner.name}`}
      onClick={async () => {
        if (!window.confirm(`Remove ${partner.name}?`)) return;
        const { error } = await supabase.from("sponsors").delete().eq("id", partner.id);
        if (error) return toast.error(describeError(error));
        await removeSiteMedia(partner.logo_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Removed");
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
