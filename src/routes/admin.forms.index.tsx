import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ClipboardList,
  Copy,
  ExternalLink,
  Inbox,
  Pencil,
  Plus,
  Trash2,
  UsersRound,
} from "lucide-react";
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
} from "@/components/admin/ui";
import { plainText } from "@/components/site/StoryText";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, formatDate, unwrap } from "@/lib/admin";
import { FORM_UPLOADS_BUCKET, formFields, formLink, type ClubForm } from "@/lib/forms";
import { removeSiteMedia, siteMediaUrl } from "@/lib/site-content";
import { copyText } from "@/lib/utils";

export const Route = createFileRoute("/admin/forms/")({
  component: () => (
    <ModuleOnly module="forms">
      <FormsPage />
    </ModuleOnly>
  ),
});

function useForms() {
  return useQuery({
    queryKey: ["forms", "admin"],
    queryFn: async () => {
      const [forms, submissions] = await Promise.all([
        supabase.from("forms").select("*").order("created_at", { ascending: false }),
        supabase.from("form_submissions").select("form_id, reviewed"),
      ]);
      const counts = new Map<string, { total: number; fresh: number }>();
      for (const s of unwrap(submissions)) {
        const c = counts.get(s.form_id) ?? { total: 0, fresh: 0 };
        c.total++;
        if (!s.reviewed) c.fresh++;
        counts.set(s.form_id, c);
      }
      return unwrap(forms).map((f) => ({
        ...f,
        counts: counts.get(f.id) ?? { total: 0, fresh: 0 },
      }));
    },
  });
}

function FormsPage() {
  const { data, isPending, error } = useForms();

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Forms"
        description="Build registration forms with a banner, title and questions: text, dates, dropdowns, tick boxes and photo or PDF uploads. Open a form to get its link, then read the responses here."
        actions={
          <>
            <NewSquadFormButton />
            <NewFormButton />
          </>
        }
      />
      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No forms yet. Use “New form” to build the first one.</Empty>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {data.map((form) => (
              <FormCard key={form.id} form={form} counts={form.counts} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function FormCard({ form, counts }: { form: ClubForm; counts: { total: number; fresh: number } }) {
  const queryClient = useQueryClient();
  const banner = siteMediaUrl(form.banner_path);
  const questions = formFields(form).filter((f) => f.type !== "heading").length;

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <Link
        to="/admin/forms/$formId"
        params={{ formId: form.id }}
        className="group block"
        aria-label={`Edit ${form.title}`}
      >
        {banner ? (
          <img src={banner} alt="" className="aspect-[3/1] w-full object-cover" />
        ) : (
          <div className="grid aspect-[3/1] place-items-center bg-gradient-to-br from-navy to-primary">
            <ClipboardList className="size-10 text-white/70" aria-hidden />
          </div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          {form.is_open ? <Badge tone="good">Open</Badge> : <Badge>Closed</Badge>}
          {counts.fresh > 0 && <Badge tone="warn">{counts.fresh} new</Badge>}
        </div>
        <h2 className="mt-2 text-xl text-navy">{form.title}</h2>
        {form.subtitle && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{plainText(form.subtitle)}</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {questions} {questions === 1 ? "question" : "questions"} · {counts.total}{" "}
          {counts.total === 1 ? "response" : "responses"} · created{" "}
          {formatDate(form.created_at.slice(0, 10))}
        </p>

        {form.is_open && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-xs">
            <span className="min-w-0 flex-1 truncate font-mono">/forms/{form.slug}</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              onClick={async () => {
                if (await copyText(formLink(form.slug))) toast.success("Link copied");
                else toast.error("Couldn't copy. Select the link and copy it.");
              }}
            >
              <Copy className="size-3.5" aria-hidden /> Copy link
            </button>
            <a
              href={`/forms/${form.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <ExternalLink className="size-3.5" aria-hidden /> Open
            </a>
          </div>
        )}

        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <Button asChild size="sm">
            <Link to="/admin/forms/$formId" params={{ formId: form.id }}>
              <Pencil aria-hidden /> Edit
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link
              to="/admin/forms/$formId"
              params={{ formId: form.id }}
              search={{ tab: "responses" }}
            >
              <Inbox aria-hidden /> Responses ({counts.total})
            </Link>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const { error } = await supabase
                .from("forms")
                .update({ is_open: !form.is_open })
                .eq("id", form.id);
              if (error) return toast.error(describeError(error));
              await queryClient.invalidateQueries({ queryKey: ["forms"] });
              toast.success(form.is_open ? "Form closed" : "Form is open");
            }}
          >
            {form.is_open ? "Close" : "Open form"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto text-destructive"
            aria-label={`Delete ${form.title}`}
            onClick={async () => {
              if (
                !window.confirm(
                  `Delete “${form.title}” and its ${counts.total} responses, including uploaded files? This can't be undone.`,
                )
              )
                return;
              await deleteForm(form);
              await queryClient.invalidateQueries({ queryKey: ["forms"] });
              toast.success("Deleted");
            }}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}

async function deleteForm(form: ClubForm) {
  // Uploaded files first, while the responses still point at them.
  const { data: files } = await supabase.storage
    .from(FORM_UPLOADS_BUCKET)
    .list(form.id, { limit: 1000 });
  if (files?.length)
    await supabase.storage
      .from(FORM_UPLOADS_BUCKET)
      .remove(files.map((f) => `${form.id}/${f.name}`));
  const { error } = await supabase.from("forms").delete().eq("id", form.id);
  if (error) {
    toast.error(describeError(error));
    return;
  }
  await removeSiteMedia(form.banner_path);
}

function NewFormButton() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="New form"
      description="Give it a title. You add the banner, subtitle and questions next."
      submitLabel="Create and edit"
      trigger={
        <Button>
          <Plus aria-hidden /> New form
        </Button>
      }
      onSubmit={async (data) => {
        const title = String(data.get("title") ?? "").trim();
        if (!title) return "Add a title.";
        const { data: form, error } = await supabase
          .from("forms")
          .insert({
            title,
            slug: "",
            fields: [
              { id: "name", type: "text", label: "Full name", required: true },
              { id: "email", type: "email", label: "Email", required: true },
              { id: "phone", type: "phone", label: "Phone", required: false },
            ],
          })
          .select("id")
          .single();
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["forms"] });
        await navigate({ to: "/admin/forms/$formId", params: { formId: form.id } });
        return null;
      }}
    >
      <Field
        label="Title"
        name="title"
        required
        maxLength={150}
        placeholder="e.g. Winter camp 2027"
      />
    </FormDialog>
  );
}

/** A ready-made form for a team to send its squad: team name, email and the players. */
function NewSquadFormButton() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="New squad form"
      description="A form where a team sends its name, email and squad: each player's name and jersey number. Row 1 is the captain, row 2 the vice-captain, and any player can be ticked as wicket keeper. Set the maximum number of players next (15 to start with)."
      submitLabel="Create and edit"
      trigger={
        <Button variant="secondary">
          <UsersRound aria-hidden /> New squad form
        </Button>
      }
      onSubmit={async (data) => {
        const title = String(data.get("title") ?? "").trim();
        if (!title) return "Add a title.";
        const { data: form, error } = await supabase
          .from("forms")
          .insert({
            title,
            slug: "",
            subtitle: "Send your team's squad: player names, roles and jersey numbers.",
            fields: [
              { id: "team_name", type: "text", label: "Team name", required: true },
              { id: "email", type: "email", label: "Email", required: true },
              {
                id: "squad",
                type: "squad",
                label: "Squad",
                required: true,
                max: 15,
                help: "Row 1 is the captain and row 2 the vice-captain. Tick the wicket keeper.",
              },
            ],
          })
          .select("id")
          .single();
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["forms"] });
        await navigate({ to: "/admin/forms/$formId", params: { formId: form.id } });
        return null;
      }}
    >
      <Field
        label="Title"
        name="title"
        required
        maxLength={150}
        defaultValue="Squad registration"
        placeholder="e.g. Squad for Finn-Bangla Cup 2027"
      />
    </FormDialog>
  );
}
