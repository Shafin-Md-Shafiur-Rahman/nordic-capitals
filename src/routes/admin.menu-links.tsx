import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, unwrap } from "@/lib/admin";
import type { MenuLink } from "@/lib/site-content";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/menu-links")({
  component: () => (
    <ModuleOnly module="menu_links">
      <MenuLinksPage />
    </ModuleOnly>
  ),
});

const builtIn = ["Home", "Squad", "Matches", "News", "Achievements", "Club", "Contact"];

function useMenuData() {
  return useQuery({
    queryKey: ["site", "menu-links", "admin"],
    queryFn: async () => {
      const [links, forms] = await Promise.all([
        supabase.from("site_menu_links").select("*").order("sort_order").order("created_at"),
        supabase.from("forms").select("id, title, slug, is_open").order("created_at", {
          ascending: false,
        }),
      ]);
      return { links: unwrap(links), forms: unwrap(forms) };
    },
  });
}

type FormOption = { id: string; title: string; slug: string; is_open: boolean };

function MenuLinksPage() {
  const { data, isPending, error } = useMenuData();
  const queryClient = useQueryClient();

  async function move(index: number, by: number) {
    if (!data) return;
    const links = [...data.links];
    const [link] = links.splice(index, 1);
    links.splice(index + by, 0, link);
    const results = await Promise.all(
      links.map((l, i) =>
        supabase.from("site_menu_links").update({ sort_order: i }).eq("id", l.id),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) toast.error(describeError(failed.error));
    await queryClient.invalidateQueries({ queryKey: ["site", "menu-links"] });
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Menu links"
        description="Add your own links to the website's main menu, for example to an open registration form. They come after the built-in pages. Tick “Highlight” to make a link stand out with an animation."
        actions={data && <LinkDialog forms={data.forms} nextOrder={data.links.length} />}
      />

      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <section className="mt-8 rounded-xl border border-border bg-card p-5 shadow-sm">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Menu preview
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
              {builtIn.map((label) => (
                <span key={label} className="text-[0.9375rem] font-medium text-muted-foreground/70">
                  {label}
                </span>
              ))}
              {data.links
                .filter((l) => l.is_visible)
                .map((l) => (
                  <PreviewLink key={l.id} link={l} />
                ))}
            </div>
          </section>

          <div className="mt-6">
            {data.links.length === 0 ? (
              <Empty>No menu links yet. Use “Add link” to add the first one.</Empty>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-sm">
                {data.links.map((link, i) => (
                  <li key={link.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="flex flex-col">
                      <button
                        type="button"
                        aria-label={`Move ${link.label} left`}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-30"
                      >
                        <ArrowUp className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${link.label} right`}
                        disabled={i === data.links.length - 1}
                        onClick={() => move(i, 1)}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-30"
                      >
                        <ArrowDown className="size-4" />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
                        {link.label}
                        {link.highlight && <Badge tone="warn">Highlighted</Badge>}
                        {link.new_tab && <Badge>New tab</Badge>}
                        {!link.is_visible && <Badge tone="bad">Hidden</Badge>}
                      </p>
                      <p className="truncate font-mono text-xs text-muted-foreground">{link.url}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          const { error } = await supabase
                            .from("site_menu_links")
                            .update({ is_visible: !link.is_visible })
                            .eq("id", link.id);
                          if (error) return toast.error(describeError(error));
                          await queryClient.invalidateQueries({ queryKey: ["site", "menu-links"] });
                          toast.success(
                            link.is_visible ? "Hidden from the menu" : "Shown in the menu",
                          );
                        }}
                      >
                        {link.is_visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                        {link.is_visible ? "Hide" : "Show"}
                      </Button>
                      <LinkDialog link={link} forms={data.forms} nextOrder={data.links.length} />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        aria-label={`Delete ${link.label}`}
                        onClick={async () => {
                          if (!window.confirm(`Remove “${link.label}” from the menu?`)) return;
                          const { error } = await supabase
                            .from("site_menu_links")
                            .delete()
                            .eq("id", link.id);
                          if (error) return toast.error(describeError(error));
                          await queryClient.invalidateQueries({ queryKey: ["site", "menu-links"] });
                          toast.success("Removed");
                        }}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PreviewLink({
  link,
}: {
  link: Pick<MenuLink, "label" | "highlight" | "url" | "new_tab">;
}) {
  const external = /^https?:\/\//.test(link.url);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[0.9375rem] font-medium whitespace-nowrap",
        link.highlight
          ? "menu-highlight rounded-full bg-gold px-3.5 py-1.5 font-semibold text-navy"
          : "text-navy",
      )}
    >
      {link.highlight && <Sparkles className="size-3.5" aria-hidden />}
      {link.label || "Link"}
      {external && link.new_tab && <ArrowUpRight className="size-3.5" aria-hidden />}
    </span>
  );
}

function LinkDialog({
  link,
  forms,
  nextOrder,
}: {
  link?: MenuLink;
  forms: FormOption[];
  nextOrder: number;
}) {
  const queryClient = useQueryClient();
  const formFor = (url: string) => forms.find((f) => `/forms/${f.slug}` === url);
  const [kind, setKind] = useState<"form" | "url">(
    link ? (formFor(link.url) ? "form" : "url") : forms.length ? "form" : "url",
  );
  const [formId, setFormId] = useState(
    (link && formFor(link.url)?.id) ?? forms.find((f) => f.is_open)?.id ?? forms[0]?.id ?? "",
  );
  const [label, setLabel] = useState(link?.label ?? "");
  const [highlight, setHighlight] = useState(link?.highlight ?? false);
  const chosen = forms.find((f) => f.id === formId);

  return (
    <FormDialog
      title={link ? "Edit menu link" : "Add menu link"}
      submitLabel={link ? "Save" : "Add link"}
      trigger={
        link ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${link.label}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add link
          </Button>
        )
      }
      onSubmit={async (data) => {
        const text = label.trim() || (kind === "form" ? (chosen?.title.slice(0, 40) ?? "") : "");
        if (!text) return "Add the text shown in the menu.";
        let url: string;
        if (kind === "form") {
          if (!chosen) return "Choose a form.";
          url = `/forms/${chosen.slug}`;
        } else {
          url = String(data.get("url") ?? "").trim();
          if (/^www\./i.test(url)) url = `https://${url}`;
          if (/^[a-z0-9-]+(\/.*)?$/i.test(url) && !url.includes(".")) url = `/${url}`;
          if (!/^\/([^/].*)?$/.test(url) && !/^https:\/\/\S+$/.test(url))
            return "Use a page on this site like /forms/winter-camp, or a full address starting with https://";
        }
        const values = {
          label: text,
          url,
          highlight,
          new_tab: data.get("new_tab") === "on",
          is_visible: data.get("is_visible") === "on",
        };
        const { error } = link
          ? await supabase.from("site_menu_links").update(values).eq("id", link.id)
          : await supabase.from("site_menu_links").insert({ ...values, sort_order: nextOrder });
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["site", "menu-links"] });
        toast.success(link ? "Saved" : "Added to the menu");
        return null;
      }}
    >
      <Field
        label="Text in the menu"
        name="label"
        required
        maxLength={40}
        placeholder="e.g. Winter camp"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        help="Keep it short: one or two words."
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Links to</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={kind === "form"}
              disabled={forms.length === 0}
              onChange={() => setKind("form")}
              className="size-4 accent-primary"
            />
            One of our forms
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={kind === "url"}
              onChange={() => setKind("url")}
              className="size-4 accent-primary"
            />
            A page or web address
          </label>
        </div>
      </fieldset>

      {kind === "form" ? (
        <div className="space-y-1.5">
          <SelectField
            label="Form"
            name="form"
            value={formId}
            onChange={(e) => {
              setFormId(e.target.value);
              const f = forms.find((x) => x.id === e.target.value);
              if (f && !label.trim()) setLabel(f.title.slice(0, 40));
            }}
          >
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
                {f.is_open ? "" : " (closed)"}
              </option>
            ))}
          </SelectField>
          {chosen && !chosen.is_open && (
            <p className="text-xs text-amber-700">
              This form is closed. Visitors see “This form isn't open” until you open it in Forms.
            </p>
          )}
        </div>
      ) : (
        <Field
          label="Address"
          name="url"
          required
          maxLength={500}
          defaultValue={link && !formFor(link.url) ? link.url : ""}
          placeholder="/news/my-story or https://example.com"
          help="A page on this site starts with /. Another website needs the full https:// address."
        />
      )}

      <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={highlight}
            onChange={(e) => setHighlight(e.target.checked)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            <span className="block font-semibold">Highlight with animation</span>
            <span className="block text-xs text-muted-foreground">
              Gold button with a soft glow and a light sweep, so visitors notice it.
            </span>
          </span>
        </label>
        <div className="flex items-center gap-3 pl-7 text-sm">
          <span className="text-xs text-muted-foreground">Looks like:</span>
          <PreviewLink link={{ label: label || "Link", highlight, url: "/", new_tab: false }} />
        </div>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            name="new_tab"
            defaultChecked={link?.new_tab ?? false}
            className="size-4 accent-primary"
          />
          Open in a new tab
        </label>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            name="is_visible"
            defaultChecked={link?.is_visible ?? true}
            className="size-4 accent-primary"
          />
          Show in the menu
        </label>
      </div>
    </FormDialog>
  );
}
